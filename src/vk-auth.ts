import bridge from "@vkontakte/vk-bridge";

type LaunchCheck = { ok: boolean; reason?: string };
const refuse = (reason: string): LaunchCheck => ({ ok:false, reason });

/** Only 'verified' authorizes VK integration. Standalone has no VK privileges.
 * No secret, launch token, user ID, or verifier response is cached or logged here. */
export async function verifyVKLaunch(): Promise<LaunchCheck> {
  const params = new URLSearchParams(window.location.search);
  const launch = new URLSearchParams();
  for (const [key, value] of params)
    if (key === "sign" || /^vk_[a-z0-9_]+$/.test(key)) launch.append(key, value);
  const iframe = bridge.isIframe(), native = bridge.isWebView();
  let vkReferrer = false;
  try {
    const ref = new URL(document.referrer);
    vkReferrer = ref.protocol === "https:" && /(^|\.)(vk\.com|vk\.ru|vk\.me)$/.test(ref.hostname);
  } catch { /* Referrer is legitimately absent in some hosts. */ }
  if (!launch.size && !native && !(iframe && (vkReferrer || !document.referrer)))
    return { ok:true, reason:"standalone" };
  if (!(native || (iframe && (vkReferrer || !document.referrer)))) return refuse("outside_vk");
  if (!launch.has("sign") || !launch.has("vk_user_id") || !launch.has("vk_app_id") || !launch.has("vk_platform"))
    return refuse("launch_missing");
  const body = launch.toString();
  if (body.length > 8192) return refuse("launch_invalid");
  let url: URL;
  try { url = new URL(String(import.meta.env?.VITE_VK_VERIFY_URL ?? "")); }
  catch { return refuse("not_configured"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return refuse("not_configured");
  const abort = new AbortController(), timeout = window.setTimeout(() => abort.abort(), 6500);
  try {
    const response = await fetch(url, {method:"POST", body,
      headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},
      credentials:"omit", cache:"no-store", redirect:"error", referrerPolicy:"no-referrer", signal:abort.signal});
    if (response.status === 401) return refuse("launch_invalid");
    if (response.status === 429) return refuse("try_later");
    if (!response.ok || !response.headers.get("content-type")?.startsWith("application/json")) return refuse("unavailable");
    const result: unknown = await response.json();
    return result && typeof result === "object" && "ok" in result && result.ok === true ?
      {ok:true, reason:"verified"} : refuse("launch_invalid");
  } catch { return refuse("unavailable"); }
  finally { window.clearTimeout(timeout); }
}
