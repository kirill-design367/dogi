FROM php:8.3-cli
RUN docker-php-ext-install pdo_mysql
WORKDIR /app
CMD ["php","-d","display_errors=0","-S","0.0.0.0:8090","-t","/app/public"]
