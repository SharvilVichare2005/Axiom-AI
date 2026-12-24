export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.hostname !== "axiomai.pages.dev") return new Response("Use the production address", {status:403})
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request)
    if (request.method === "POST" && request.headers.get("Origin") !== url.origin) return new Response(null,{status:403})
    url.hostname = "axiomai.sharvilvichare2704.workers.dev"
    return fetch(new Request(url, request), {redirect:"manual"})
  }
}
