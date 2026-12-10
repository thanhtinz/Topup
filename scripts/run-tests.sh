#!/usr/bin/env bash
# Chạy TOÀN BỘ test scripts/test-*.ts với DB SẠCH cho từng test.
#
# Vì sao: các test dùng chung một DB local và nhiều test phá dữ liệu của nhau
# (đổi lastSyncAt/enabled của nhà cung cấp, tiêu số dư user demo, gộp/xoá
# game seed...). Chạy nối tiếp trên cùng DB từng cho 10 kết quả FAIL giả
# trong đợt audit 2026-11-27 trong khi chạy riêng từng test đều PASS.
# Runner này xoá trắng + seed lại DB trước MỖI test nên kết quả tin được.
#
# Cách dùng: bash scripts/run-tests.sh [tên-test ...]
#   Không tham số: chạy tất cả. Có tham số: chỉ chạy các test được nêu
#   (ví dụ: bash scripts/run-tests.sh test-merge test-pkg-images).
# Server local :3107 được tự khởi động (build hiện tại) vì vài test gọi HTTP
# (test-api-v1, test-arcadezy-webhook-local); test-enrich cần mạng thật.
set -u
cd "$HOME/workspace/bnt-topup"
export CHECKPOINT_DISABLE=1
export PRISMA_QUERY_ENGINE_LIBRARY="$PWD/node_modules/@prisma/engines/libquery_engine-debian-openssl-3.0.x.so.node"
export PRISMA_SCHEMA_ENGINE_BINARY="$PWD/node_modules/@prisma/engines/schema-engine-debian-openssl-3.0.x"

RESULTS=/tmp/bnt-test-results.txt
: > "$RESULTS"

wipe_db() {
  runuser -u nobody -- env LD_LIBRARY_PATH=/tmp/pgbin/lib HOME=/tmp/pg-home /tmp/pgbin/bin/pg_ctl -D /tmp/pg-data-topup stop -m fast > /dev/null 2>&1
  rm -rf /tmp/pg-data-topup
  bash scripts/pg-local.sh > /dev/null 2>&1
}

# Server cho các test HTTP (dùng build .next hiện tại)
SERVER_STARTED=""
if ! curl -s -o /dev/null http://127.0.0.1:3107/api/health; then
  if [ -f /tmp/start-local.sh ]; then
    nohup /tmp/start-local.sh > /tmp/bnt-test-server.log 2>&1 &
    SERVER_STARTED=1
    for i in $(seq 1 20); do curl -s -o /dev/null http://127.0.0.1:3107/api/health && break; sleep 1; done
  else
    echo "LƯU Ý: không có /tmp/start-local.sh và server :3107 chưa chạy — các test HTTP sẽ FAIL." >> "$RESULTS"
  fi
fi

if [ $# -gt 0 ]; then
  TESTS=""
  for n in "$@"; do TESTS="$TESTS scripts/$n.ts"; done
else
  TESTS=$(ls scripts/test-*.ts)
fi

pass=0; fail=0; failed_names=""
for f in $TESTS; do
  name=$(basename "$f")
  wipe_db
  out=$(timeout 600 npx tsx "$f" 2>&1)
  code=$?
  if [ $code -eq 0 ]; then
    pass=$((pass + 1)); echo "PASS $name" >> "$RESULTS"
  else
    fail=$((fail + 1)); failed_names="$failed_names $name"
    echo "FAIL $name (exit=$code)" >> "$RESULTS"
    echo "$out" | grep -E "FAIL|Error" | head -5 >> "$RESULTS"
  fi
  echo "[$name] exit=$code"
done

[ -n "$SERVER_STARTED" ] && fuser -k 3107/tcp > /dev/null 2>&1
echo "===== TỔNG: $pass PASS, $fail FAIL${failed_names:+ — hỏng:$failed_names} =====" >> "$RESULTS"
cat "$RESULTS"
