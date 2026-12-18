# Hello Fuska hosting

The root Docker Compose setup serves `Hello_Fuska.html` at
`https://hellofuska.foodbela.com` through Caddy, with automatic HTTPS.

1. Create a DNS A record: `hellofuska` pointing to the VPS public IPv4 address.
   If an AAAA record exists, it must point to this VPS's working IPv6 address.
2. Upload `Hello_Fuska.html` into `restaurants-websites/hellofuska/` inside
   the existing VPS project, and deploy the updated root `docker-compose.yml`
   and `deploy/caddy/Caddyfile`.
3. From that project directory, validate and apply:

   ```sh
   docker compose config --quiet
   docker compose run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   docker compose up -d --no-deps caddy
   docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
   curl -I https://hellofuska.foodbela.com
   ```

Ports 80 and 443 must reach Caddy for HTTPS certificate issuance.
After later HTML edits, upload the updated HTML; no image build is needed.

Upload the `assets/` directory alongside the HTML. Images use content hashes
in their filenames and are cached for one year. When changing an image, use
a new filename so visitors receive the updated version. HTML is compressed
by Caddy and does not receive this long-lived asset cache policy.
