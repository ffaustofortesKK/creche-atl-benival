# Desinstalador da Colégio Santa Maria Gaspar — Gestão
$ErrorActionPreference = 'Continue'
$destino = Join-Path $env:LOCALAPPDATA 'Colegio-SMG'
$ambiente = [Environment]::GetFolderPath('Desktop')
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Colegio Santa Maria Gaspar'

Write-Host 'Desinstalar a Colégio Santa Maria Gaspar — Gestão' -ForegroundColor Cyan
Get-ChildItem -Path $ambiente -Filter '*Santa Maria Gaspar - *.lnk' -ErrorAction SilentlyContinue | Remove-Item -Force
if (Test-Path $menu) { Remove-Item $menu -Recurse -Force }
Write-Host 'Atalhos removidos.'

$r = Read-Host 'Quer APAGAR também todos os dados (alunos, pagamentos, armazém, funcionários)? Escreva SIM para apagar, ou Enter para manter'
if ($r -eq 'SIM') {
    Remove-Item $destino -Recurse -Force
    Write-Host 'Programa e dados apagados.' -ForegroundColor Yellow
} else {
    Get-ChildItem $destino -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne 'dados' } | Remove-Item -Recurse -Force
    Write-Host "Programa removido. Os dados foram mantidos em $destino\dados (voltam a aparecer se instalar de novo)."
}
Read-Host 'Carregue Enter para fechar'
