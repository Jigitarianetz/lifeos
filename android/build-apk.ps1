# Builds LifeOS.apk. Tools live in E:\android-tools, nothing is installed system-wide.
# Usage: powershell -ExecutionPolicy Bypass -File android\build-apk.ps1
param([switch]$Debug)
$ErrorActionPreference = 'Stop'
$tools = 'E:\android-tools'
$work  = 'E:\lifeos-android'
$repo  = Split-Path -Parent $PSScriptRoot
$src   = Join-Path $work 'src'

$env:JAVA_HOME = "$tools\jdk"
$env:ANDROID_HOME = "$tools\sdk"
$env:ANDROID_SDK_ROOT = "$tools\sdk"
$env:GRADLE_USER_HOME = "$tools\gradle-home"
$env:Path = "$tools\jdk\bin;$env:Path"

# 1. Copy the native project and the web app to a plain ASCII path (Android tools dislike other paths)
New-Item -ItemType Directory -Force $src | Out-Null
robocopy $PSScriptRoot $src /MIR /XD build .gradle assets /XF local.properties /NFL /NDL /NJH /NJS /NP | Out-Null
$www = Join-Path $src 'app\src\main\assets\www'
if (Test-Path $www) { Remove-Item -Recurse -Force $www }
New-Item -ItemType Directory -Force $www | Out-Null
Copy-Item (Join-Path $repo 'index.html'), (Join-Path $repo 'manifest.webmanifest') $www
foreach ($d in 'css', 'js', 'icons', 'fonts') { Copy-Item -Recurse (Join-Path $repo $d) (Join-Path $www $d) }
Set-Content -Path (Join-Path $src 'local.properties') -Value "sdk.dir=E\:\\android-tools\\sdk" -Encoding ascii

# 2. Signing key: created once, kept outside the repository. Updates install over the old version.
$ksDir = "$tools\keystore"
$ks = "$ksDir\lifeos.jks"
$passFile = "$ksDir\pass.txt"
if (-not (Test-Path $ks)) {
  New-Item -ItemType Directory -Force $ksDir | Out-Null
  $p = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
  Set-Content -Path $passFile -Value $p -Encoding ascii -NoNewline
  & "$tools\jdk\bin\keytool.exe" -genkeypair -keystore $ks -storepass $p -keypass $p -alias lifeos -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=LifeOS" | Out-Null
}
$pass = (Get-Content $passFile -Raw).Trim()

# 3. Version: taken from the web app version and the build time
$ver = '1'
$m = Select-String -Path (Join-Path $repo 'sw.js') -Pattern "lifeos-v(\d+)" | Select-Object -First 1
if ($m) { $ver = $m.Matches[0].Groups[1].Value }
$code = [int](Get-Date -Format 'yyMMddHH')

# 4. Build
$task = if ($Debug) { 'assembleDebug' } else { 'assembleRelease' }
& "$tools\gradle\bin\gradle.bat" -p $src $task --no-daemon -q "-PlifeosKeystore=$ks" "-PlifeosKeystorePass=$pass" "-PlifeosVersionName=$ver" "-PlifeosVersionCode=$code"
if ($LASTEXITCODE -ne 0) { throw "Gradle build failed ($LASTEXITCODE)" }

if ($Debug) { "DEBUG APK: $(Join-Path $src 'app\build\outputs\apk\debug\app-debug.apk')"; return }
$apk = Join-Path $src 'app\build\outputs\apk\release\app-release.apk'
$dist = Join-Path $repo 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
Copy-Item $apk (Join-Path $dist 'LifeOS.apk') -Force
"APK: $(Join-Path $dist 'LifeOS.apk')  version $ver ($code)  $([math]::Round((Get-Item $apk).Length / 1MB, 2)) MB"
