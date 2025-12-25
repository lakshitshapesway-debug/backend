# Script to stop backend server on port 3001
$port = 3001
$connections = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue

if ($connections) {
    foreach ($conn in $connections) {
        $procId = $conn.OwningProcess
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc) {
            Write-Host "Stopping process $procId ($($proc.ProcessName))..."
            Stop-Process -Id $procId -Force
            Write-Host "Server stopped successfully"
        }
    }
} else {
    Write-Host "No server found running on port $port"
}

