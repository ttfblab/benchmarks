# Fly-hosted WordPress target — the first host under benchmark.
# Stock WordPress (official image) + the SQLite Database Integration drop-in,
# so the whole site lives on one machine+volume and needs no MySQL app.
#
# Build context: this directory. Pin the WP image tag when upgrading and
# record the change in git history — target image digests are written into
# every results file.

FROM wordpress:php8.3-apache

RUN set -eux; \
    cd /tmp; \
    curl -fsSL -o sqlite-integration.zip \
      https://downloads.wordpress.org/plugin/sqlite-database-integration.zip; \
    mkdir -p /usr/src/wordpress/wp-content/plugins; \
    unzip -q sqlite-integration.zip -d /usr/src/wordpress/wp-content/plugins/; \
    cp /usr/src/wordpress/wp-content/plugins/sqlite-database-integration/db.copy \
       /usr/src/wordpress/wp-content/db.php; \
    rm sqlite-integration.zip

# /var/www/html is volume-mounted per target machine; the official entrypoint
# seeds it on first boot and our db.php + plugin travel with the copy.
