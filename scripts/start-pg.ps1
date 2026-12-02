$pgbin = "C:\Users\style\pg17\bin\bin"
$data  = "C:\Users\style\pg17\data"
$log   = "C:\Users\style\pg17\pg.log"

# NOTE: unrelated stale postgres procs from an old elevated installer may exist
# and cannot be killed without admin. Only the port matters.
$existing = (Get-Process postgres -ErrorAction SilentlyContinue | Measure-Object).Count
Write-Output "postgres_procs_note=$existing (may include unrelated stale procs)"

# kill any stale pg_ctl
Get-Process pg_ctl -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

# already listening? done
if ((Test-NetConnection -ComputerName 127.0.0.1 -Port 5433 -WarningAction SilentlyContinue).TcpTestSucceeded) {
  Write-Output "PG_READY_5433"; exit 0
}

# start postmaster detached, DLL dir on PATH for child workers
$env:PATH = "$pgbin;C:\Users\style\pg17\bin\lib;$env:PATH"
Start-Process -FilePath "$pgbin\postgres.exe" -ArgumentList "-D `"$data`" -p 5433 -h 127.0.0.1" `
  -WindowStyle Hidden -RedirectStandardError $log

for ($i=0; $i -lt 15; $i++) {
  Start-Sleep 2
  $ok = (Test-NetConnection -ComputerName 127.0.0.1 -Port 5433 -WarningAction SilentlyContinue).TcpTestSucceeded
  if ($ok) { Write-Output "PG_READY_5433"; exit 0 }
}
Write-Output "PG_FAIL"
Get-Content $log -Tail 10
exit 2
