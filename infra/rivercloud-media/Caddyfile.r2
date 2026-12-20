{$RIVERCLOUD_DOMAIN} {
  encode zstd gzip

  @api path /v1/* /health
  handle @api {
    reverse_proxy api:8788
  }

  handle {
    respond "Not found" 404
  }
}
