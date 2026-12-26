# Roadmap
- [ ] Chat: guest matching and live chat verified on the real backend. Still unverified: report and block in the app.
- [ ] Google sign-in (the only way to save an account or sign in): built, waiting on the user to enable the Google provider and manual linking in their Supabase project and list the app URLs under Redirect URLs; then test saving a guest and signing in.
- [ ] User must add .env to the platform-managed .gitignore; .dev.vars is already ignored.
- [ ] Owner's panel (/admin, five taps on the logo): built; sign-in screen checked. Waiting on the user to run db/fanly_admin.sql in their Supabase; then verify sign-in with the real password, chats, reports, restrict/ban/delete, accounts and the online count.
