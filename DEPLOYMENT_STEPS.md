# Deployment Steps for stage.nostr.info

## 1. SSH into the Server
Connect to your remote server using SSH.
```bash
ssh username@your_server_ip
```

## 2. Update System Packages
Update the package list and upgrade installed packages.
```bash
sudo apt update && sudo apt upgrade -y
```

## 3. Install Docker & Docker Compose
Install Docker and Docker Compose for backend services.
```bash
sudo apt install docker.io docker-compose -y
```

## 4. Clone the Repository (if needed)
Clone your project repository to the server.
```bash
git clone <repo_url>
cd nostr.info
```

## 5. Configure Environment Variables
Copy and edit the environment file for backend services.
```bash
cp backend/.env.example backend/.env
# Edit backend/.env as needed
```

## 6. Start Backend Services
Start PostgreSQL, Redis, API, and Collector with Docker Compose.
```bash
cd backend
sudo docker-compose up -d
```

## 7. Run Database Migrations
Run migrations inside the API container to initialize the database.
```bash
sudo docker-compose exec api npm run db:migrate
```

## 8. Install Ruby, Bundler, and Jekyll
Install Ruby and required gems for the Jekyll frontend.
```bash
sudo apt install ruby-full build-essential zlib1g-dev -y
gem install bundler jekyll
```

## 9. Install Jekyll Dependencies
Install project dependencies for the frontend.
```bash
cd /home/turizspace/Desktop/nostr.info
bundle install
```

## 10. Build the Jekyll Site
Build the static site for production.
```bash
JEKYLL_ENV=production bundle exec jekyll build
```

## 11. Install and Configure Nginx
Install Nginx to serve the static site and proxy API requests.
```bash
sudo apt install nginx -y
sudo mkdir -p /var/www/stage.nostr.info
sudo rsync -a _site/ /var/www/stage.nostr.info/
sudo chown -R www-data:www-data /var/www/stage.nostr.info
```

## 12. Configure Nginx Server Block
Create and enable the Nginx config for your domain.
```bash
sudo nano /etc/nginx/sites-available/stage.nostr.info
# (Paste config, save and exit)
sudo ln -s /etc/nginx/sites-available/stage.nostr.info /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## 13. Update DNS
Point the A record for stage.nostr.info to your server’s public IP (done by domain admin).

## 14. Enable HTTPS with Let’s Encrypt
Install Certbot and obtain an SSL certificate.
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d stage.nostr.info
```

## 15. Verify Deployment
Check your site in a browser:
- http://stage.nostr.info
- https://stage.nostr.info


Check backend health (internal):
```bash
curl http://localhost:3000/health
```

Check backend health (public, via Nginx):
```bash
curl https://stage.nostr.info/health
```

If you get a 404, ensure your Nginx config includes:
```nginx
location /health {
	proxy_pass http://localhost:3000/health;
	proxy_set_header Host $host;
	proxy_set_header X-Real-IP $remote_addr;
	proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
	proxy_set_header X-Forwarded-Proto $scheme;
}
```
and reload Nginx after editing.

---

**You are now live with a secure, production-ready deployment!**
