# =========================================================
#  Instalador da Colégio Santa Maria Gaspar — Gestão (Windows)
#  Copia o sistema para este computador e cria atalhos para
#  cada módulo no Ambiente de Trabalho e no Menu Iniciar.
# =========================================================
$ErrorActionPreference = 'Stop'
$origem  = Join-Path $PSScriptRoot 'app'
$destino = Join-Path $env:LOCALAPPDATA 'Colegio-SMG'
$perfil  = Join-Path $destino 'dados'          # onde ficam guardados os dados (não apagar)

Write-Host ''
Write-Host '=============================================' -ForegroundColor Cyan
Write-Host '   Colégio Santa Maria Gaspar — Instalação no computador'     -ForegroundColor Cyan
Write-Host '=============================================' -ForegroundColor Cyan
Write-Host ''

if (-not (Test-Path (Join-Path $origem 'index.html'))) {
    Write-Host 'Não encontrei a pasta "app". Extraia o ZIP inteiro (botão direito > Extrair tudo) e execute de novo o instalar.bat.' -ForegroundColor Red
    exit 1
}

# 1) Navegador (Edge vem com o Windows; Chrome também serve)
$candidatos = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$navegador = $candidatos | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $navegador) {
    Write-Host 'Não encontrei o Microsoft Edge nem o Google Chrome. Instale um deles e tente novamente.' -ForegroundColor Red
    exit 1
}

# 2) Escolher os módulos para este computador
$modulos = [ordered]@{
    '1' = @{ id = 'administracao'; nome = 'Secretaria';        ficheiro = 'index.html?modulo=administracao' }
    '2' = @{ id = 'tesouraria';    nome = 'Tesouraria';        ficheiro = 'index.html?modulo=tesouraria' }
    '3' = @{ id = 'estoque';       nome = 'Armazém';           ficheiro = 'index.html?modulo=estoque' }
    '4' = @{ id = 'rh';            nome = 'Recursos Humanos';  ficheiro = 'index.html?modulo=rh' }
    '5' = @{ id = 'cantina';       nome = 'Cantina';           ficheiro = 'cantina.html' }
    '6' = @{ id = 'admin';         nome = 'Administrador';     ficheiro = 'admin.html' }
    '7' = @{ id = 'professor';     nome = 'Professor';         ficheiro = 'professor.html' }
}
Write-Host 'Que módulos quer instalar NESTE computador?'
foreach ($k in $modulos.Keys) { Write-Host ("   {0} - {1}" -f $k, $modulos[$k].nome) }
Write-Host ''
$resposta = Read-Host 'Escreva os números separados por vírgula (ex.: 2,6) ou carregue Enter para instalar todos'
if ([string]::IsNullOrWhiteSpace($resposta)) { $escolha = @($modulos.Keys) }
else { $escolha = @($resposta -split '[,; ]+' | Where-Object { $modulos.Contains($_) } | Select-Object -Unique) }
if ($escolha.Count -eq 0) { Write-Host 'Nenhum módulo válido escolhido.' -ForegroundColor Red; exit 1 }

# 3) Copiar os ficheiros (os dados existentes NÃO são apagados)
Write-Host ''
Write-Host "A copiar o sistema para $destino ..."
New-Item -ItemType Directory -Force -Path $destino | Out-Null
New-Item -ItemType Directory -Force -Path $perfil  | Out-Null
& robocopy.exe $origem $destino /E /R:1 /W:1 /XD dados /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Write-Host "Erro ao copiar os ficheiros (código $LASTEXITCODE)." -ForegroundColor Red; exit 1 }
foreach ($s in 'desinstalar.ps1', 'iniciar.ps1') { Copy-Item -Path (Join-Path $PSScriptRoot $s) -Destination $destino -Force }
# configuração deste PC (navegador e pasta de dados), usada pelo iniciar.ps1
@{ navegador = $navegador; perfil = $perfil } | ConvertTo-Json | Set-Content -Path (Join-Path $destino 'config-local.json') -Encoding UTF8

# 4) Criar atalhos
$ambiente = [Environment]::GetFolderPath('Desktop')
$menu     = Join-Path ([Environment]::GetFolderPath('Programs')) 'Colegio Santa Maria Gaspar'
New-Item -ItemType Directory -Force -Path $menu | Out-Null
$shell = New-Object -ComObject WScript.Shell
$ps = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$iniciar = Join-Path $destino 'iniciar.ps1'

foreach ($k in $escolha) {
    $m = $modulos[$k]
    foreach ($pasta in @($ambiente, $menu)) {
        $lnk = $shell.CreateShortcut((Join-Path $pasta ("Colegio Santa Maria Gaspar - {0}.lnk" -f $m.nome)))
        # o atalho passa pelo iniciar.ps1, que instala as atualizações antes de abrir
        $lnk.TargetPath       = $ps
        $lnk.Arguments        = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$iniciar`" -Modulo $($m.id)"
        $lnk.WorkingDirectory = $destino
        $lnk.IconLocation     = (Join-Path $destino ("icons\{0}.ico" -f $m.id))
        $lnk.Description      = "Colégio Santa Maria Gaspar — $($m.nome)"
        $lnk.Save()
    }
    Write-Host ("   [OK] Atalho criado: Colegio Santa Maria Gaspar - {0}" -f $m.nome) -ForegroundColor Green
}

# O módulo "Administração" passou a chamar-se "Secretaria": apaga os atalhos com o nome antigo
foreach ($pasta in @($ambiente, $menu)) { foreach ($velho in @('Administração','Estoque')) { Remove-Item -Path (Join-Path $pasta ('Colegio Santa Maria Gaspar - {0}.lnk' -f $velho)) -Force -ErrorAction SilentlyContinue } }

# Atalho para atualizar (só no Menu Iniciar)
$atu = $shell.CreateShortcut((Join-Path $menu 'Atualizar Colegio Santa Maria Gaspar.lnk'))
$atu.TargetPath = $ps
$atu.Arguments  = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$iniciar`" -SoAtualizar"
$atu.IconLocation = (Join-Path $destino 'icons\admin.ico')
$atu.Save()

# Atalho para desinstalar (só no Menu Iniciar)
$des = $shell.CreateShortcut((Join-Path $menu 'Desinstalar Colegio Santa Maria Gaspar.lnk'))
$des.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$des.Arguments  = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $destino 'desinstalar.ps1')`""
$des.Save()

Write-Host ''
Write-Host 'Instalação concluída!' -ForegroundColor Green
Write-Host 'Os atalhos estão no Ambiente de Trabalho e no Menu Iniciar (pasta "Colegio Santa Maria Gaspar").'
Write-Host 'Todos os módulos instalados neste computador partilham os mesmos dados.'
Write-Host 'Faça cópias de segurança no módulo Administrador > Cópia de segurança.'
