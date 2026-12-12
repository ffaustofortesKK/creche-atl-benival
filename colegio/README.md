# Colégio Santa Maria Gaspar — Gestão

Sistema para gerir o Colégio Santa Maria Gaspar: Secretaria, **Académico**, Tesouraria, Cantina, Armazém, Recursos Humanos, Administrador, **app do Professor**, app dos encarregados e site. É um programa separado do da Creche e ATL - Benival (dados, apps e atualizações próprios), publicado na pasta `colegio/` do repositório creche-atl-benival: https://ffaustofortesKK.github.io/creche-atl-benival/colegio/instalar.html

## Académico e app do Professor

- **Turmas** por ano letivo (Iniciação, Primário 1.ª–6.ª, I Ciclo 7.ª–9.ª, II Ciclo 10.ª–12.ª), com sala, período, capacidade e diretor(a) de turma.
- **Disciplinas** por classe (lista inicial editável) e **Professores**: cada professor (funcionário do RH com cargo "Professor") recebe as suas turmas e disciplinas e um acesso à **app do Professor** (`professor.html`), enviado por WhatsApp.
- **Provas**: o professor marca as provas (MAC — avaliação contínua, NPP — prova do professor, NPT — prova trimestral); os pais são avisados na app.
- **Lançar notas (pautas)**: grelha por turma, disciplina e trimestre; ao guardar, as notas entram logo nas pautas, nos boletins e na app dos pais (com aviso). MT = média de MAC, NPP e NPT; MF = média dos trimestres. Escala 0–10 no Primário e 0–20 no I e II Ciclo (configurável).
- **Boletins** imprimíveis, média geral, negativas e situação (transita / não transita).
- **Horários** semanais por turma; o professor vê o seu horário e as aulas do dia.
- **Matrículas**: confirmação por ano letivo (com cobrança opcional) e **Abrir novo ano letivo** com passagem de classe.
- O professor só vê as turmas e disciplinas que lhe foram atribuídas. Conta de exemplo: `professor` / `prof123`.

## Áreas

| Área | O que tem |
|---|---|
| **Secretaria** | Cadastro completo dos alunos (encarregados, telefones, WhatsApp, BI/NIF, pessoas autorizadas a recolher, saúde, alergias, **seguro**), **entradas e saídas** diárias, **transporte** (rotas e motoristas), **viaturas** (matrícula, lugares, seguro, inspeção e licença com alertas, manutenções e abastecimentos) e **caixa de reclamações** dos pais com link de WhatsApp |
| **Tesouraria** | Propinas e transporte cobrados **automaticamente** todos os meses, **alertas de atraso** com lembrete por WhatsApp, registo de pagamentos com **fatura-recibo automática** (numerada, imprimível em PDF), cobranças avulsas (matrícula, uniforme…), pagamentos adiantados, **saídas de caixa** (dinheiro entregue para compras e combustível, com vale, prestação de contas e troco), despesas, saldo do caixa e **contabilidade** (exportação dos documentos do período em Excel) |
| **Armazém** | Produtos do colégio (alimentação, higiene, limpeza, material didático…), entradas e saídas com histórico, **alertas de stock baixo e de validade** |
| **Recursos Humanos** | Ficha dos funcionários e contratos, **registo diário de presenças e faltas**, férias e licenças, processamento de salários com recibo de vencimento |
| **Administrador** | Vê e entra em **todas** as áreas, gere utilizadores e perfis, configurações do colégio e cópias de segurança |

Cada funcionário entra com o seu utilizador e só vê a sua área. O painel inicial mostra os alertas de cada área (propinas em atraso, seguros a expirar, stock baixo, contratos a terminar, reclamações abertas).

## Novidades: cartão do aluno, cantina e app dos pais

- **Cartão do aluno com código QR** (*Secretaria → Cartões dos alunos*): imprime cartões em tamanho de cartão bancário. No **Posto de entrada**, passar o cartão regista a entrada e depois a saída, e os pais recebem o aviso.
- **Carteira / saldo** (*Tesouraria → Carteiras*): os pais carregam saldo na tesouraria (com recibo CR numerado). O aluno paga na cantina com o cartão.
- **Cantina** (app própria, `cantina.html`): **Venda com cartão** de refeições da **ementa** e de produtos do armazém marcados "Vende-se aos alunos". A venda é recusada se o produto estiver bloqueado pelos pais, se o saldo não chegar ou se passar o limite diário, e os pais são avisados.
- **Site do colégio** (`site/`): atividades, localização por GPS, contactos, novidades, galeria, quadro de honra, festa de final de ano com contagem decrescente, e sugestões e reclamações (que chegam a *Reclamações*). O conteúdo é gerido em *Secretaria → Site do colégio*.
- **Matrícula**: ao registar um aluno, o cartão e o acesso do encarregado à app são criados logo. A ficha tem a foto e a autorização (obrigatória) de publicação no site; só os alunos autorizados podem ir para o quadro de honra.
- **Alergias**: produtos e pratos têm alergénios (marcados ou detetados no nome e nos ingredientes). Se a ficha do aluno tiver essa alergia, a cantina recusa a venda e os pais recebem um alerta.
- **Produtos da cantina** (*Cantina → Produtos da cantina*): bebidas, refeições, sobremesas, snacks, fruta…, com preço, alergénios e controlo de stock opcional.
- **Ficha preenchida pelos pais**: na app, os pais atualizam a saúde, o seguro e os autorizados a recolher. Saúde e seguro entram logo; os autorizados precisam da confirmação da secretaria (*Secretaria → Fichas dos pais*).
- **Eventos** (*Secretaria → Eventos*): passeios, festas, reuniões, com horário, local e valor. A cobrança é criada sozinha e os pais respondem "Vai / Não vai" na app.
- **Avisos aos pais** e **App dos encarregados** (*Secretaria*): acessos por telefone + PIN, carta com código QR para os pais.
- **App dos encarregados** (`pais.html`): presenças, propinas, saldo e movimentos, limite diário, ementa e produtos com **bloqueio**, eventos e alertas.
- **App dos pais sem ligação online — atualizações por WhatsApp**: em *Secretaria → App dos encarregados*, "📤 Atualização" envia ao encarregado um link com os dados dos filhos, cifrado com o PIN dele (sem o PIN não abre). O que o pai muda na app (bloqueios, limite, ficha, eventos) volta à escola por WhatsApp num código `BNV1:` que se cola em "📥 Receber alterações dos pais". Não é automático; para isso, ligue o Supabase.
- **Dois encarregados e irmãos**: ao registar um aluno, o pai e a mãe recebem acesso (cada um com o seu PIN). Quem tem vários filhos no colégio vê todos na mesma app.
- **Ligação online** (Supabase): todos os computadores e a app dos pais com os mesmos dados. Ver **[LIGACAO-ONLINE.md](LIGACAO-ONLINE.md)**.

## Aplicações

| Aplicação | Onde | Quem entra |
|---|---|---|
| Colegio Santa Maria Gaspar - Secretaria | PC (atalho) | Secretaria e Administrador |
| Colegio Santa Maria Gaspar - Tesouraria | PC (atalho) | Tesouraria e Administrador |
| Colegio Santa Maria Gaspar - Armazém | PC (atalho) | Armazém e Administrador |
| Colegio Santa Maria Gaspar - Recursos Humanos | PC (atalho) | RH e Administrador |
| Colegio Santa Maria Gaspar - Cantina | PC ou tablet (atalho / `cantina.html`) | Cantina e Administrador |
| Colegio Santa Maria Gaspar - Administrador | PC (atalho) **e telemóvel Android / iPhone** (`admin.html`) | Só o Administrador (vê tudo) |
| **SMG Pais** | Telemóvel dos encarregados (`pais.html`) | Encarregados, com telefone + PIN |

Cada app de módulo mostra apenas esse módulo. A app do Administrador (`admin.html`) mostra tudo.

### Instalar no PC (Windows 10/11)

Use o ficheiro `Santa Maria Gaspar-Setup-Windows.zip` (ou a pasta `instalador-windows/` + os ficheiros do sistema dentro de `app/`):

1. Botão direito no ZIP → **Extrair tudo**.
2. Duplo clique em **instalar.bat**. Se aparecer "O Windows protegeu o seu PC", clique em *Mais informações → Executar mesmo assim*.
3. Escolha os módulos para esse computador (ex.: só `2` no PC da tesouraria, ou Enter para todos).
4. Aparecem atalhos **Colegio Santa Maria Gaspar - …** no Ambiente de Trabalho e no Menu Iniciar. Abrem numa janela própria, sem barra do navegador, e funcionam sem internet.

O sistema fica em `%LOCALAPPDATA%\Colegio-SMG` e os dados em `%LOCALAPPDATA%\Colegio-SMG\dados`. Para desinstalar: *Menu Iniciar → Colegio Santa Maria Gaspar → Desinstalar* (pergunta se quer manter os dados).

### Instalar a app do Administrador no telemóvel

A app do telemóvel é instalada a partir do site no GitHub Pages (tem de ser `https`). Depois de publicar (ver abaixo), abra no telemóvel:

`https://SEU-UTILIZADOR.github.io/gestao-colégio/admin.html`

- **Android (Chrome):** toque em **Instalar aplicação** no ecrã de entrada, ou menu ⋮ → *Instalar app* / *Adicionar ao ecrã principal*.
- **iPhone (Safari):** botão **Partilhar** → **Adicionar ao ecrã principal**.

Fica um ícone "SMG Admin" no ecrã, abre em ecrã inteiro e funciona sem internet. Só utilizadores com perfil Administrador conseguem entrar.

Ao publicar uma versão nova no GitHub, altere `VERSAO` em `sw.js` (ex.: `colegio-smg-v3`) para os telemóveis receberem a atualização.

## Como usar

Também pode abrir o ficheiro `index.html` diretamente num navegador (Chrome, Edge ou Firefox): é o sistema completo, onde cada utilizador vê a sua área.

Contas iniciais (**altere as senhas** depois de entrar, no botão "Senha"):

| Utilizador | Senha | Perfil |
|---|---|---|
| admin | admin123 | Administrador (tudo) |
| administracao | adm123 | Secretaria |
| tesouraria | tes123 | Tesouraria |
| estoque | est123 | Armazém |
| rh | rh123 | Recursos Humanos |
| cantina | can123 | Cantina |

App dos pais (demonstração, no mesmo aparelho): telefone **923456789**, PIN **123456**.

O sistema arranca com **dados de exemplo**. Para começar a usar a sério: *Administrador → Cópia de segurança → Apagar dados de demonstração*. Depois configure o nome, NIF, WhatsApp, propina padrão e dia de vencimento em *Administrador → Configurações*.

## Publicar no GitHub

```bash
git init
git add .
git commit -m "Sistema de gestão do colégio"
git branch -M main
git remote add origin https://github.com/SEU-UTILIZADOR/gestao-colégio.git
git push -u origin main
```

Para ter o sistema online: no repositório, vá a **Settings → Pages**, escolha a branch `main` e a pasta `/ (root)`. O site fica em `https://SEU-UTILIZADOR.github.io/gestao-colégio/`.

## Atualizações do programa

- *Administrador → Atualizações* mostra a versão instalada e a mais recente no GitHub. **Atualizar todos os programas** faz aparecer em todos os programas o aviso "Há uma atualização" (outros módulos do PC, outros PCs e telemóvel, com a ligação online).
- **PCs instalados:** os atalhos verificam o GitHub ao abrir e instalam a versão nova sozinhos (precisa de internet). Os dados (pasta `dados`) nunca são tocados. Também há *Menu Iniciar → Colegio Santa Maria Gaspar → Atualizar*. Quem instalou antes desta versão tem de correr o `instalar.bat` novo uma vez.
- **Para quem altera o código:** ao publicar uma alteração, aumente o número em `js/versao.js` **e** em `versao.json` (formato `ANO.MÊS.DIA.N`) e escreva as novidades em `versao.json`.

## Estrutura do código

```
index.html
css/style.css
js/db.js                      base de dados local, dados de exemplo
js/ui.js                      componentes (janelas, formulários, tabelas, WhatsApp)
js/app.js                     login, permissões, menu e navegação
js/modulos/administracao.js   alunos, entradas/saídas, transporte, reclamações
js/modulos/tesouraria.js      propinas, alertas, pagamentos, faturas, despesas
js/modulos/caixa.js           saídas de caixa (vales, prestação de contas, saldo)
js/modulos/contabilidade.js   exportação para o contabilista
js/modulos/viaturas.js        viaturas, documentos, manutenções
js/exportar.js                gerador de Excel (.xlsx) e CSV, sem internet
js/modulos/cartao.js          cartão QR, posto de entrada, venda com cartão, carteiras
js/modulos/cantina.js         ementa e produtos da cantina
js/alergias.js                deteção de alergénios (escola e app dos pais)
js/modulos/pais-escola.js     notificações, acessos dos pais, eventos, avisos
js/nuvem.js                   sincronização online (Supabase)
js/pais.js, pais.html         app dos encarregados
js/vendor/qrcode.js           gerador de QR (Kazuhiko Arase, licença MIT)
supabase.sql                  base de dados online + regras de segurança
js/modulos/estoque.js         produtos e movimentos
js/modulos/rh.js              funcionários, ausências, salários
js/modulos/administrador.js   painel, utilizadores, configurações, cópias
admin.html                    app do Administrador (telemóvel e PC)
manifest*.json, sw.js, icons/ instalação como app e funcionamento sem internet
instalador-windows/           instalador para PC (instalar.bat)
```

Cada módulo é independente e regista as suas páginas em `Pages`. Para acrescentar uma página nova, crie a função `render` no módulo e acrescente a chave no `MENU` de `js/app.js`.

## Importante: onde ficam os dados

- **Sem ligação online:** os dados ficam no navegador de cada computador. Os módulos instalados no mesmo computador partilham os dados, mas computadores diferentes não. A app dos pais só funciona em modo de demonstração.
- **Com ligação online** ([LIGACAO-ONLINE.md](LIGACAO-ONLINE.md)): todos os computadores, o telemóvel do Administrador e a app dos pais usam os mesmos dados. A sincronização é feita de 15 em 15 segundos e sempre que se grava. Sem internet, o sistema continua a funcionar e envia tudo quando a internet voltar.
- Os pais nunca acedem diretamente à base de dados: só às funções `pais_*` de `supabase.sql`, que devolvem apenas os dados dos seus filhos. Estas regras foram testadas.
- O login dos funcionários separa as áreas para organizar o trabalho. A proteção dos dados online é feita pela conta do colégio no Supabase.
- Faça **cópias de segurança** regularmente (*Administrador → Cópia de segurança → Descarregar cópia*).

## Notas

- Os botões de WhatsApp abrem o WhatsApp com a mensagem já escrita (lembrete de propina, confirmação de pagamento, resposta a reclamações). A mensagem só é enviada quando carrega em enviar no WhatsApp.
- Descontos de IRT e INSS nos salários são introduzidos manualmente em "Ajustar".
- As faturas-recibo são documentos internos. Se o colégio precisar de faturação certificada pela AGT, isso exige um software de faturação certificado.
