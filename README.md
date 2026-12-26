# GBLU CAMS – setup
1. Create a project at supabase.com. In SQL Editor, run supabase/schema.sql once.
2. Authentication: turn off public sign-ups, then add your user. Run (with your email):
   insert into admins select id,'owner' from auth.users where email='you@example.com';
   Extra admins: same, with 'editor'.
3. Put your Project URL and anon key in web/config.js.
4. Deploy ONLY the web/ folder (Netlify, Vercel or Cloudflare Pages). Add that address under Authentication > URL Configuration.
5. Sign in and upload the three files from private-assets/. Keep that folder private.
Backup: export the CSV regularly and use Supabase database backups or pg_dump. Keep copies of the assets.
Test before real use: sign in, issue one test certificate in a test program, scan its QR, revoke it, verify again.
Every certificate carries web/gblu-qr.png, which opens https://gbluglobal-debug.github.io/GBLU/ (not a per-certificate check).
