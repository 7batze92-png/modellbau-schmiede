import { getChatGPTUser } from "@/app/chatgpt-auth";
import { env } from "cloudflare:workers";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, {params}: {params:Promise<{id:string}>}) {
  const user = await getChatGPTUser();
  if (!user || !env.DB) return new Response(null,{status:401});
  const {id} = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null,{status:404});
  const row = await env.DB.prepare("SELECT data FROM records WHERE owner=? AND id=? AND kind='asset'")
    .bind(user.userId,id).first<{data:string}>();
  if (!row) return new Response(null,{status:404});
  const image = JSON.parse(row.data).image as string;
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!match) return new Response(null,{status:404});
  const bytes = Uint8Array.from(atob(match[1]), c => c.charCodeAt(0));
  return new Response(bytes,{headers:{"Content-Type":"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
