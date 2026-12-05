<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Telegram notices: sent only server-side from src/lib/telegram.functions.ts; DB columns telegram_notified_at (success) + telegram_last_attempt_at (30s lease, cleared on failure) prevent duplicates without losing notices. Why: no PII to Telegram, retry-safe.
- Request photo validation checks both filename extension and MIME; Storage independently restricts MIME and numbered UUID paths. Why: client checks can be bypassed.
- Admin photo previews use the existing Dialog and img, never direct document navigation. Why: untrusted uploads must not become active documents.
