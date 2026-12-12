# =========================================================
#  Colégio Santa Maria Gaspar — abrir um programa (com atualização automática)
#  Usado pelos atalhos. Antes de abrir, verifica no GitHub se há uma versão
#  nova e, se houver, instala-a (os dados não são tocados).
#     iniciar.ps1 -Modulo tesouraria
#     iniciar.ps1 -SoAtualizar      (só atualiza e mostra o resultado)
# =========================================================
param([string]$Modulo = 'admin', [switch]$SoAtualizar)
$ErrorActionPreference = 'Stop'
$destino = Join-Path $env:LOCALAPPDATA 'Colegio-SMG'
$fonteVersao = 'https://raw.githubusercontent.com/ffaustofortesKK/creche-atl-benival/main/colegio/versao.json'
$fonteZip    = 'https://github.com/ffaustofortesKK/creche-atl-benival/archive/refs/heads/main.zip'

function Num([string]$v) { (($v -split '\.') | ForEach-Object { '{0:D6}' -f [int]$_ }) -join '.' }

function Atualizar {
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
    try { $remota = Invoke-RestMethod -Uri ($fonteVersao + '?t=' + [DateTime]::Now.Ticks) -TimeoutSec 5 -UseBasicParsing }
    catch { return @{ estado = 'sem-internet' } }
    $local = $null
    try { $local = Get-Content (Join-Path $destino 'versao.json') -Raw | ConvertFrom-Json } catch { }
    if ($local -and ((Num $remota.versao) -le (Num $local.versao))) { return @{ estado = 'atual'; versao = $local.versao } }
    $tmp = Join-Path $env:TEMP ('smg-' + [guid]::NewGuid().ToString('N'))
    # pequena janela para a pessoa saber que está a atualizar
    $janela = $null
    try {
        Add-Type -AssemblyName System.Windows.Forms
        $janela = New-Object System.Windows.Forms.Form
        $janela.Text = 'Colégio Santa Maria Gaspar'; $janela.Width = 420; $janela.Height = 130
        $janela.StartPosition = 'CenterScreen'; $janela.FormBorderStyle = 'FixedDialog'; $janela.ControlBox = $false; $janela.TopMost = $true
        $texto = New-Object System.Windows.Forms.Label
        $texto.Text = "A instalar a versão $($remota.versao) do programa...`nAguarde um momento."; $texto.AutoSize = $false; $texto.Dock = 'Fill'; $texto.TextAlign = 'MiddleCenter'
        $janela.Controls.Add($texto); $janela.Show(); [System.Windows.Forms.Application]::DoEvents()
    } catch { }
    try {
        New-Item -ItemType Directory -Path $tmp | Out-Null
        $zip = Join-Path $tmp 'versao.zip'
        Invoke-WebRequest -Uri $fonteZip -OutFile $zip -TimeoutSec 120 -UseBasicParsing
        Expand-Archive -Path $zip -DestinationPath $tmp -Force
        $raiz = Get-ChildItem -Path $tmp -Directory | Select-Object -First 1
        # o colégio está na pasta "colegio" do repositório
        if ($raiz -and (Test-Path (Join-Path $raiz.FullName 'colegio\index.html'))) { $raiz = Get-Item (Join-Path $raiz.FullName 'colegio') }
        if (-not $raiz -or -not (Test-Path (Join-Path $raiz.FullName 'index.html'))) { return @{ estado = 'erro'; erro = 'Ficheiro descarregado incompleto.' } }
        # copia o programa; nunca toca na pasta "dados" (onde estão os registos)
        & robocopy.exe $raiz.FullName $destino /E /R:1 /W:1 /XD instalador-windows dados .git .github /XF *.md *.sql .gitignore /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { return @{ estado = 'erro'; erro = "Falha ao copiar (código $LASTEXITCODE)." } }
        foreach ($s in 'iniciar.ps1', 'desinstalar.ps1') {
            $f = Join-Path $raiz.FullName "instalador-windows\$s"
            if (Test-Path $f) { Copy-Item -Path $f -Destination $destino -Force }
        }
        return @{ estado = 'atualizado'; versao = $remota.versao }
    }
    catch { return @{ estado = 'erro'; erro = $_.Exception.Message } }
    finally {
        if ($janela) { $janela.Close() }
        Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
}

$r = Atualizar

if ($SoAtualizar) {
    Add-Type -AssemblyName System.Windows.Forms
    $msg = switch ($r.estado) {
        'atualizado'   { "O programa foi atualizado para a versão $($r.versao). Feche e abra de novo os programas que estejam abertos." }
        'atual'        { "O programa já está na versão mais recente ($($r.versao))." }
        'sem-internet' { 'Sem ligação à internet. Tente mais tarde.' }
        default        { "Não foi possível atualizar: $($r.erro)" }
    }
    [System.Windows.Forms.MessageBox]::Show($msg, 'Colégio Santa Maria Gaspar') | Out-Null
    exit
}

# abrir o programa pedido
$cfg = Get-Content (Join-Path $destino 'config-local.json') -Raw | ConvertFrom-Json
$paginas = @{
    administracao = 'index.html?modulo=administracao'; tesouraria = 'index.html?modulo=tesouraria'
    estoque = 'index.html?modulo=estoque'; rh = 'index.html?modulo=rh'; cantina = 'cantina.html'; admin = 'admin.html'; professor = 'professor.html'
}
$pagina = $paginas[$Modulo]; if (-not $pagina) { $pagina = 'admin.html' }
$partes = $pagina -split '\?', 2
$url = ([System.Uri](Join-Path $destino $partes[0])).AbsoluteUri
if ($partes.Count -gt 1) { $url = "${url}?$($partes[1])" }
Start-Process -FilePath $cfg.navegador -ArgumentList @("--app=`"$url`"", "--user-data-dir=`"$($cfg.perfil)`"", '--no-first-run', '--no-default-browser-check')
