import { getPortalAccess } from "@/lib/crm/portal-access";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const company = url.searchParams.get("client");
  try {
    const access = await getPortalAccess(company);
    return new Response(null, {
      status:
        access.status === 200
          ? access.scope.companyId === company
            ? 204
            : 403
          : access.status,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
