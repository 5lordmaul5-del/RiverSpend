# Core Signals schema replay

Retrigger local disposable database replay after adding `20261010130000_signals_core_foundation.sql`, which creates the baseline conversations, messages and statuses tables before the November device-key/consent migration. The previous run started before this migration commit was pushed. No production database is changed.
