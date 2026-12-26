# Deployment

You need one Node server with a **persistent disk**. Serverless or static-only hosting will lose the database and images.
Run a single instance (SQLite).

## Production settings
```
SITE_URL=https://yourdomain.in
COOKIE_SECURE=1
TRUST_PROXY=1
ADMIN_EMAIL=...
ADMIN_PASSWORD=...        (long and unique)
DATA_DIR=/var/lib/git-telecom
```

## Option A: Linux VPS (Ubuntu)
Install Node 22.13+, nginx and certbot. Copy the project to `/srv/git-telecom`, then:
```
npm ci && npm run build
sudo mkdir -p /var/lib/git-telecom && sudo chown www-data /var/lib/git-telecom
```
Run `seed` with the same `DATA_DIR` as the service, as the service user:
`sudo -u www-data node --env-file=.env scripts/seed.js`

`/etc/systemd/system/git-telecom.service`
```
[Unit]
Description=Global India Telecom
After=network.target
[Service]
User=www-data
WorkingDirectory=/srv/git-telecom
ExecStart=/usr/bin/node --env-file=.env server/index.js
Restart=always
[Install]
WantedBy=multi-user.target
```
`sudo systemctl enable --now git-telecom`

nginx site:
```
server {
  server_name yourdomain.in;
  client_max_body_size 4m;
  location / {
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```
Then `sudo certbot --nginx -d yourdomain.in`.

## Option B: Docker
```
docker build -t git-telecom .
docker run -d --restart=always -p 127.0.0.1:4000:4000 -v gitdata:/data --env-file .env git-telecom
```
Remove the quotes around values in `.env` for Docker, and do not set DATA_DIR there. Put HTTPS in front as above.

## Option C: managed Node hosting
Build command `npm ci && npm run build`, start command `npm run seed && npm start`, attach a persistent disk and point `DATA_DIR` at it.

## Backups
Stop the service, copy the whole `DATA_DIR` folder, start it again. Do this daily and keep a copy off the server.

## After going live
Submit `https://yourdomain.in/sitemap.xml` in Google Search Console. Publish privacy, warranty and returns information, since the site collects names, phone numbers and addresses.
