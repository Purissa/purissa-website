$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$destination = Join-Path $project '.local/windows-admin'
New-Item -ItemType Directory -Path $destination -Force | Out-Null
foreach ($folder in @('runtime','scripts','admin-dist')) { New-Item -ItemType Directory -Path (Join-Path $destination $folder) -Force | Out-Null }
Copy-Item -LiteralPath (Get-Command node).Source -Destination (Join-Path $destination 'runtime/node.exe')
$nodeVersion = & node -p 'process.version'
Invoke-WebRequest -UseBasicParsing -Uri "https://raw.githubusercontent.com/nodejs/node/$nodeVersion/LICENSE" -OutFile (Join-Path $destination 'runtime/Node-LICENSE.txt')
Copy-Item -Path (Join-Path $project 'admin-dist/*') -Destination (Join-Path $destination 'admin-dist') -Recurse -Force
Copy-Item -LiteralPath (Join-Path $project 'scripts/serve-admin.mjs') -Destination (Join-Path $destination 'scripts/serve-admin.mjs')
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
& $compiler /nologo /target:exe "/out:$destination/Purissa Admin.exe" (Join-Path $project 'scripts/windows-launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Windows launcher compilation failed' }
Set-Content -LiteralPath (Join-Path $destination 'READ-ME.txt') -Encoding utf8 -Value 'Extract all files, then open Purissa Admin.exe. No Node.js installation is needed. Connect to R2 using your own bucket-scoped credentials. Credentials and unsaved edits remain only in memory. Closing the admin loses unsaved edits. Do not share your R2 secret key.'
Write-Output $destination
