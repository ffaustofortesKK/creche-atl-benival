# Creche e ATL - Benival — Gestão

Sistema para gerir a Creche e ATL - Benival, organizado em **4 áreas** e um perfil de **Administrador** com acesso a tudo.

| Área | O que tem |
|---|---|
| **Administração** | Cadastro completo das crianças (encarregados, telefones, WhatsApp, BI/NIF, pessoas autorizadas a recolher, saúde, alergias, **seguro**), **entradas e saídas** diárias, **transporte** (rotas e motoristas), **viaturas** (matrícula, lugares, seguro, inspeção e licença com alertas, manutenções e abastecimentos) e **caixa de reclamações** dos pais com link de WhatsApp |
| **Tesouraria** | Propinas e transporte cobrados **automaticamente** todos os meses, **alertas de atraso** com lembrete por WhatsApp, registo de pagamentos com **fatura-recibo automática** (numerada, imprimível em PDF), cobranças avulsas (matrícula, uniforme…), pagamentos adiantados, **saídas de caixa** (dinheiro entregue para compras e combustível, com vale, prestação de contas e troco), despesas, saldo do caixa e **contabilidade** (exportação dos documentos do período em Excel) |
| **Estoque** | Produtos da creche (alimentação, higiene, limpeza, material didático…), entradas e saídas com histórico, **alertas de stock baixo e de validade** |
| **Recursos Humanos** | Ficha dos funcionários e contratos, **registo diário de presenças e faltas**, férias e licenças, processamento de salários com recibo de vencimento |
| **Administrador** | Vê e entra em **todas** as áreas, gere utilizadores e perfis, configurações da creche e cópias de segurança |

Cada funcionário entra com o seu utilizador e só vê a sua área. O painel inicial mostra os alertas de cada área (propinas em atraso, seguros a expirar, stock baixo, contratos a terminar, reclamações abertas).

## Aplicações

| Aplicação | Onde | Quem entra |
|---|---|---|
| Creche e ATL Benival - Administração | PC (atalho) | Administração e Administrador |
| Creche e ATL Benival - Tesouraria | PC (atalho) | Tesouraria e Administrador |
| Creche e ATL Benival - Estoque | PC (atalho) | Estoque e Administrador |
| Creche e ATL Benival - Recursos Humanos | PC (atalho) | RH e Administrador |
| Creche e ATL Benival - Administrador | PC (atalho) **e telemóvel Android / iPhone** | Só o Administrador (vê tudo) |

Cada app de módulo mostra apenas esse módulo. A app do Administrador (`admin.html`) mostra tudo.

### Instalar no PC (Windows 10/11)

Use o ficheiro `Benival-Setup-Windows.zip` (ou a pasta `instalador-windows/` + os ficheiros do sistema dentro de `app/`):

1. Botão direito no ZIP → **Extrair tudo**.
2. Duplo clique em **instalar.bat**. Se aparecer "O Windows protegeu o seu PC", clique em *Mais informações → Executar mesmo assim*.
3. Escolha os módulos para esse computador (ex.: só `2` no PC da tesouraria, ou Enter para todos).
4. Aparecem atalhos **Creche e ATL Benival - …** no Ambiente de Trabalho e no Menu Iniciar. Abrem numa janela própria, sem barra do navegador, e funcionam sem internet.

O sistema fica em `%LOCALAPPDATA%\ATL-Benival` e os dados em `%LOCALAPPDATA%\ATL-Benival\dados`. Para desinstalar: *Menu Iniciar → Creche e ATL Benival → Desinstalar* (pergunta se quer manter os dados).

### Instalar a app do Administrador no telemóvel

A app do telemóvel é instalada a partir do site no GitHub Pages (tem de ser `https`). Depois de publicar (ver abaixo), abra no telemóvel:

`https://SEU-UTILIZADOR.github.io/gestao-creche/admin.html`

- **Android (Chrome):** toque em **Instalar aplicação** no ecrã de entrada, ou menu ⋮ → *Instalar app* / *Adicionar ao ecrã principal*.
- **iPhone (Safari):** botão **Partilhar** → **Adicionar ao ecrã principal**.

Fica um ícone "Benival Admin" no ecrã, abre em ecrã inteiro e funciona sem internet. Só utilizadores com perfil Administrador conseguem entrar.

Ao publicar uma versão nova no GitHub, altere `VERSAO` em `sw.js` (ex.: `atl-benival-v3`) para os telemóveis receberem a atualização.

## Como usar

Também pode abrir o ficheiro `index.html` diretamente num navegador (Chrome, Edge ou Firefox): é o sistema completo, onde cada utilizador vê a sua área.

Contas iniciais (**altere as senhas** depois de entrar, no botão "Senha"):

| Utilizador | Senha | Perfil |
|---|---|---|
| admin | admin123 | Administrador (tudo) |
| administracao | adm123 | Administração |
| tesouraria | tes123 | Tesouraria |
| estoque | est123 | Estoque |
| rh | rh123 | Recursos Humanos |

O sistema arranca com **dados de exemplo**. Para começar a usar a sério: *Administrador → Cópia de segurança → Apagar dados de demonstração*. Depois configure o nome, NIF, WhatsApp, propina padrão e dia de vencimento em *Administrador → Configurações*.

## Publicar no GitHub

```bash
git init
git add .
git commit -m "Sistema de gestão da creche"
git branch -M main
git remote add origin https://github.com/SEU-UTILIZADOR/gestao-creche.git
git push -u origin main
```

Para ter o sistema online: no repositório, vá a **Settings → Pages**, escolha a branch `main` e a pasta `/ (root)`. O site fica em `https://SEU-UTILIZADOR.github.io/gestao-creche/`.

## Estrutura do código

```
index.html
css/style.css
js/db.js                      base de dados local, dados de exemplo
js/ui.js                      componentes (janelas, formulários, tabelas, WhatsApp)
js/app.js                     login, permissões, menu e navegação
js/modulos/administracao.js   crianças, entradas/saídas, transporte, reclamações
js/modulos/tesouraria.js      propinas, alertas, pagamentos, faturas, despesas
js/modulos/caixa.js           saídas de caixa (vales, prestação de contas, saldo)
js/modulos/contabilidade.js   exportação para o contabilista
js/modulos/viaturas.js        viaturas, documentos, manutenções
js/exportar.js                gerador de Excel (.xlsx) e CSV, sem internet
js/modulos/estoque.js         produtos e movimentos
js/modulos/rh.js              funcionários, ausências, salários
js/modulos/administrador.js   painel, utilizadores, configurações, cópias
admin.html                    app do Administrador (telemóvel e PC)
manifest*.json, sw.js, icons/ instalação como app e funcionamento sem internet
instalador-windows/           instalador para PC (instalar.bat)
```

Cada módulo é independente e regista as suas páginas em `Pages`. Para acrescentar uma página nova, crie a função `render` no módulo e acrescente a chave no `MENU` de `js/app.js`.

## Importante: onde ficam os dados

Nesta versão os dados ficam guardados **no navegador do computador onde o sistema é usado** (localStorage):

- Os módulos instalados **no mesmo computador** partilham os dados.
- **Computadores diferentes e o telemóvel têm dados separados.** Se a secretaria e a tesouraria usarem PCs diferentes, não veem os mesmos registos, e a app do Administrador no telemóvel não vê o que foi registado no PC. Para já, instale os módulos todos num único computador, ou passe os dados com *Cópia de segurança → Descarregar* num lado e *Importar* no outro.
- Limpar o histórico/dados do navegador apaga os registos. Faça **cópias de segurança** regularmente (*Administrador → Cópia de segurança → Descarregar cópia*).
- O login separa as áreas para organizar o trabalho, mas não é segurança forte: alguém com conhecimentos técnicos e acesso ao computador consegue ver os dados.

**Próximo passo recomendado:** ligar o sistema a uma base de dados online (por exemplo Supabase ou Firebase). Assim todos os computadores e telemóveis partilham os mesmos dados, com login seguro e cópias automáticas. A estrutura do código (`DB.list / get / insert / update / remove`) já está preparada para essa troca.

## Notas

- Os botões de WhatsApp abrem o WhatsApp com a mensagem já escrita (lembrete de propina, confirmação de pagamento, resposta a reclamações). A mensagem só é enviada quando carrega em enviar no WhatsApp.
- Descontos de IRT e INSS nos salários são introduzidos manualmente em "Ajustar".
- As faturas-recibo são documentos internos. Se a creche precisar de faturação certificada pela AGT, isso exige um software de faturação certificado.
