FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN set -eu; case "$TARGETARCH" in \
  amd64) arch=64bit; hash=321ee249f44c78053234fec0f36101092bc6021bf24939e15e0cc2449c5ed250 ;; \
  arm64) arch=ARM64; hash=2ed4e1436bb3be1265966af8eba95dd25e28f3a9f92d0a58d371ed14dbaf550f ;; \
  *) exit 1 ;; esac; \
  curl --fail --location --max-time 120 -o /tmp/cli.tar.gz "https://github.com/arduino/arduino-cli/releases/download/v1.6.0/arduino-cli_1.6.0_Linux_${arch}.tar.gz"; \
  echo "$hash  /tmp/cli.tar.gz" | sha256sum -c -; \
  tar -xzf /tmp/cli.tar.gz -C /usr/local/bin arduino-cli; rm /tmp/cli.tar.gz
ENV ARDUINO_DIRECTORIES_DATA=/opt/arduino ARDUINO_DIRECTORIES_DOWNLOADS=/tmp/downloads ARDUINO_DIRECTORIES_USER=/tmp/user HOME=/tmp
RUN arduino-cli core update-index && arduino-cli core install arduino:avr@1.8.7 && rm -rf /tmp/downloads
COPY compile.sh /usr/local/bin/compile
USER 65534:65534
ENTRYPOINT ["sh","/usr/local/bin/compile"]
