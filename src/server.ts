import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { supabaseAdmin, SERVER_IMAGE_BUCKET } from "./lib/supabase-server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => ((m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry)),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return brandedErrorResponse();
}

async function handleImageUpload(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const imageId = url.searchParams.get("id");
  if (!imageId) {
    return new Response(JSON.stringify({ error: "Missing image id" }), { status: 400, headers: { "content-type": "application/json" } });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { "content-type": "application/json" } });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof Blob)) {
    return new Response(JSON.stringify({ error: "No file uploaded" }), { status: 400, headers: { "content-type": "application/json" } });
  }

  const { data: existingRow, error: selectError } = await supabaseAdmin
    .from("image_overrides")
    .select("path")
    .eq("id", imageId)
    .single();

  if (selectError && selectError.code !== "PGRST116") {
    return new Response(JSON.stringify({ error: selectError.message }), { status: 500, headers: { "content-type": "application/json" } });
  }

  const objectPath = `${imageId}-${Date.now()}.jpg`;
  const { error: uploadError } = await supabaseAdmin.storage.from(SERVER_IMAGE_BUCKET).upload(objectPath, file, {
    upsert: false,
  });

  if (uploadError) {
    return new Response(JSON.stringify({ error: uploadError.message }), { status: 500, headers: { "content-type": "application/json" } });
  }

  const { data: publicData, error: urlError } = supabaseAdmin.storage
    .from(SERVER_IMAGE_BUCKET)
    .getPublicUrl(objectPath);

  if (urlError || !publicData?.publicUrl) {
    return new Response(JSON.stringify({ error: urlError?.message ?? "Unable to build public URL" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }

  const { error: saveError } = await supabaseAdmin
    .from("image_overrides")
    .upsert({ id: imageId, path: objectPath, url: publicData.publicUrl }, { onConflict: "id" });

  if (saveError) {
    return new Response(JSON.stringify({ error: saveError.message }), { status: 500, headers: { "content-type": "application/json" } });
  }

  if (existingRow?.path && existingRow.path !== objectPath) {
    await supabaseAdmin.storage.from(SERVER_IMAGE_BUCKET).remove([existingRow.path]);
  }

  return new Response(JSON.stringify({ url: publicData.publicUrl, path: objectPath }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

async function handleImageOverride(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const imageId = url.searchParams.get("id");
  if (!imageId) {
    return new Response(JSON.stringify({ error: "Missing image id" }), { status: 400, headers: { "content-type": "application/json" } });
  }

  if (request.method === "GET") {
    const { data, error } = await supabaseAdmin
      .from("image_overrides")
      .select("url, path")
      .eq("id", imageId)
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { "content-type": "application/json" } });
    }

    if (!data) {
      return new Response(JSON.stringify({ url: null, path: null }), { status: 200, headers: { "content-type": "application/json" } });
    }

    return new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
  }

  if (request.method === "DELETE") {
    const { data: row, error: selectError } = await supabaseAdmin
      .from("image_overrides")
      .select("path")
      .eq("id", imageId)
      .single();

    if (selectError && selectError.code !== "PGRST116") {
      return new Response(JSON.stringify({ error: selectError.message }), { status: 500, headers: { "content-type": "application/json" } });
    }

    if (row?.path) {
      await supabaseAdmin.storage.from(SERVER_IMAGE_BUCKET).remove([row.path]);
    }

    const { error: deleteError } = await supabaseAdmin
      .from("image_overrides")
      .delete()
      .eq("id", imageId);

    if (deleteError) {
      return new Response(JSON.stringify({ error: deleteError.message }), { status: 500, headers: { "content-type": "application/json" } });
    }

    return new Response(JSON.stringify({ url: null }), { status: 200, headers: { "content-type": "application/json" } });
  }

  return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { "content-type": "application/json" } });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      if (url.pathname === "/api/upload-image") {
        return await handleImageUpload(request);
      }

      if (url.pathname === "/api/image-override") {
        return await handleImageOverride(request);
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return brandedErrorResponse();
    }
  },
};
