# RC-416: local-only development identity bootstrap

This helper closes the external-issuer dependency **for local synthetic development only**.
It generates a random 256-bit HS256 key and distinct user/worker JWTs locally, with no
network access and no third-party service. The generated `.riverssai-dev.env` file is
created with mode 0600 and must never be committed or shared.

## Setup
From `infra/river-ai`:

```sh
python3 bootstrap-local-dev.py
set -a
source .riverssai-dev.env
set +a
./start-local.sh
```

The local user token is available in `RIVERSSAI_LOCAL_USER_TOKEN`. It and the worker token
expire after one hour. Run the bootstrap again to refresh them. Keep the service bound to
loopback. This bootstrap does not create a token-issuing endpoint, widen capabilities,
allow arbitrary shell/code execution, or replace a production identity provider.

The helper's generated secret file is local state, not repository content. Confirm it is
excluded by git ignore before use and do not upload it.
