git pull origin master

bundle install
bundle exec jekyll build

npm install
npm run build:charts

cp -r _site/* /var/www/stage.nostr.info/
# Or update your Nginx config to point to the correct directory

cd backend
docker-compose build --no-cache
docker-compose up -d

sudo systemctl restart nginx
# Or: sudo service nginx restart  





# Stop compose if running
docker-compose down

# Remove ALL stopped containers (important)
docker rm $(docker ps -aq) 2>/dev/null

# Remove old images related to your project
docker rmi $(docker images -q) 2>/dev/null

# Clean docker system state aggressively
docker system prune -a --volumes -f

# Rebuild and start fresh
docker-compose build --no-cache
docker-compose up -d

# Restart nginx last
sudo nginx -t
sudo systemctl restart nginx


