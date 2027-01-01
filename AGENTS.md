<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Vault requests use an isolated memory-only client with a PIN header; database and storage policies verify it alongside ownership, so UI state alone never grants access.
- Vault media uses authenticated downloads and revoked object URLs, never reusable signed links, to keep PIN checks on file access.
- Android app is a Capacitor shell loading the published URL (capacitor.config.ts); the APK is built by .github/workflows/build-apk.yml because the sandbox has no Android SDK. Native background GPS registers the BackgroundGeolocation plugin via a dynamic import of @capacitor/core (the remote-URL bridge lacks registerPlugin); never import native-only packages in web code.

- Location tracking is owned by the signed-in home screen, not a tab; server-enforced pauses and consent gate history so navigation cannot restart unauthorized sharing.
