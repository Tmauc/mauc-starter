import type { APIRoute } from "astro";
import { buildAdminClearCookie } from "../../../lib/auth/adminAuth";

export const POST: APIRoute = ({ url }) => {
  const isHttps = url.protocol === "https:";
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: { "Set-Cookie": buildAdminClearCookie(isHttps) },
    },
  );
};
