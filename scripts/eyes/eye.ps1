# eye.ps1 — L'occhio di Daimon su Windows
# Installazione: Task Scheduler ogni 10 minuti

param(
    [string]$DaimonUrl = $env:DAIMON_URL,
    [string]$DaimonKey = $env:DAIMON_KEY
)

if (-not $DaimonUrl) { $DaimonUrl = "https://your-server:3000/api/perception/eye" }
if (-not $DaimonKey) { $DaimonKey = "daimon-eye-secret-change-me" }

$tmpFile = "$env:TEMP\daimon_eye.png"

# Take screenshot using .NET
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$screen = [System.Windows.Forms.Screen]::PrimaryScreen
$bitmap = New-Object System.Drawing.Bitmap($screen.Bounds.Width, $screen.Bounds.Height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.CopyFromScreen($screen.Bounds.Location, [System.Drawing.Point]::Empty, $screen.Bounds.Size)

# Resize to 800px wide
$ratio = 800 / $bitmap.Width
$newHeight = [int]($bitmap.Height * $ratio)
$resized = New-Object System.Drawing.Bitmap(800, $newHeight)
$g = [System.Drawing.Graphics]::FromImage($resized)
$g.DrawImage($bitmap, 0, 0, 800, $newHeight)
$resized.Save($tmpFile, [System.Drawing.Imaging.ImageFormat]::Jpeg)

$g.Dispose()
$graphics.Dispose()
$bitmap.Dispose()
$resized.Dispose()

# Base64 encode
$bytes = [System.IO.File]::ReadAllBytes($tmpFile)
$b64 = [Convert]::ToBase64String($bytes)

# Send to Daimon
$body = @{
    screenshot = $b64
    device = $env:COMPUTERNAME
    timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri $DaimonUrl -Method Post -Body $body -ContentType "application/json" -Headers @{ Authorization = "Bearer $DaimonKey" }
} catch {
    Write-Error "Failed to send screenshot: $_"
}

# Cleanup
Remove-Item -Path $tmpFile -ErrorAction SilentlyContinue
