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

- Route account-data consumers through `account-client` and gate the temporary demo with `DEMO_MODE`; this isolates session-local demo state without modifying the generated integration or database.
- Demo catalogs mirror the existing SQL seed configuration, and demo mutations preserve reward validation; this keeps the presentation consistent with the real account experience.
- Bundle sample metadata and texts only for existing demo-account reading; discovery always uses the existing live Gutendex integration and reports service errors rather than substituting the demo collection.
- Centralize display-only title parsing and reviewed cover eligibility in `book-display`; this preserves raw metadata and prevents unverified stored or catalog images from bypassing the cover policy.
