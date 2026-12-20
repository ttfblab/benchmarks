# Fly-hosted WordPress target — the first host under benchmark.
# Stock WordPress (official image) + the SQLite Database Integration drop-in,
# so the whole site lives on one machine+volume and needs no MySQL app.
#
# Build context: this directory. Target image digests are written into every
# results file.

# Pinned 2026-12-19; upgrade = resolve new digest, update pin, commit (the
# result provenance chain reads the built image's digest, not this file).
#  - base: OCI index digest of wordpress:php8.3-apache at pin time
#  - plugin: sqlite-database-integration 3.2.1 (versioned URL; sha256 checked
#    at build — a "latest" URL is a mutable reference, not a pin)
FROM wordpress@sha256:8d801e7fb2d029f6c8c98c64e342bd20aff3e35eb0f7a6bb9b7cb303d126bfa4

RUN set -eux; \
    apt-get update && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*; \
    cd /tmp; \
    curl -fsSL -o sqlite-integration.zip \
      https://downloads.wordpress.org/plugin/sqlite-database-integration.3.2.1.zip; \
    echo "931fb6767b8296e69eb6e681725f4b194cc7faabb9b0976150553d14277bf798  sqlite-integration.zip" | sha256sum -c -; \
    mkdir -p /usr/src/wordpress/wp-content/plugins; \
    unzip -q sqlite-integration.zip -d /usr/src/wordpress/wp-content/plugins/; \
    cp /usr/src/wordpress/wp-content/plugins/sqlite-database-integration/db.copy \
       /usr/src/wordpress/wp-content/db.php; \
    rm sqlite-integration.zip; \
    # The SQLite drop-in makes setup-config.php fatal, so wp-config.php must
    # exist out-of-band: use the image's docker template (env-overridable
    # salts; defaults are fine for a disposable test target).
    cp /usr/src/wordpress/wp-config-docker.php /usr/src/wordpress/wp-config.php

# /var/www/html is volume-mounted per target machine; the official entrypoint
# seeds it on first boot and our db.php + plugin travel with the copy.
