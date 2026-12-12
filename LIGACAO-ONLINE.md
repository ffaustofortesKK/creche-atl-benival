# Ligação online — guia passo a passo

Com a ligação online:

- todos os computadores do colégio (secretaria, tesouraria, cantina, administrador) veem **os mesmos dados**;
- o Administrador acompanha tudo no telemóvel;
- os **encarregados de educação** veem na app deles os dados dos filhos: entradas e saídas, propinas, saldo do cartão, cantina, eventos e alertas.

O serviço usado é o **Supabase**, que tem um plano gratuito suficiente para um colégio. Faz-se uma única vez e demora cerca de 15 minutos.

> Nunca escreva a senha nem as chaves do Supabase numa conversa, num e-mail ou no WhatsApp. Escreva-as apenas no próprio sistema, em *Configurações*.

---

## 1. Criar a conta e o projeto

1. Abra **https://supabase.com** e carregue em **Start your project**. Crie a conta (pode entrar com a conta do GitHub).
2. Carregue em **New project**:
   - **Name:** `colegio-santa-maria-gaspar`
   - **Database Password:** crie uma senha forte e guarde-a num lugar seguro;
   - **Region:** escolha a mais próxima (por exemplo, uma região da Europa).
3. Carregue em **Create new project** e espere 1 a 2 minutos.

## 2. Criar a conta do colégio (para os computadores)

1. No menu da esquerda: **Authentication → Users → Add user → Create new user**.
2. Escreva o **e-mail do colégio** e uma **senha** (diferente das outras) e marque **Auto Confirm User**.
3. Ainda em **Authentication**, abra as definições de **Sign In / Providers** e **desligue** a opção **Allow new users to sign up**. Assim ninguém consegue criar contas sozinho.

## 3. Criar a base de dados

1. No menu da esquerda: **SQL Editor → New query**.
2. Abra o ficheiro [`supabase.sql`](supabase.sql), copie **todo** o conteúdo e cole-o no editor.
3. Na linha marcada com `<<< TROCAR`, ponha o **e-mail do colégio** do passo 2.
4. Carregue em **Run**. Deve aparecer *Success*.

## 4. Copiar os dados de ligação

Em **Project Settings → API Keys** (em algumas versões aparece como **Data API**), copie:

- o **Project URL** (algo como `https://abcdefgh.supabase.co`);
- a chave **anon public** (pode aparecer como **publishable key**).

**Não use** a chave `service_role` / `secret`: essa nunca deve sair do painel do Supabase.

## 5. Ligar o computador principal

1. No computador principal, entre como **admin**.
2. Se ainda tiver os dados de exemplo: **Administrador → Cópia de segurança → Apagar dados de demonstração**.
3. Vá a **Administrador → Configurações → Ligação online** e preencha o Project URL, a chave, o e-mail e a senha da conta do colégio.
4. Em **Este aparelho**, escolha **É o computador principal: enviar os dados deste computador**.
5. Carregue em **Ligar**. No topo do ecrã aparece **☁ Sincronizado**.

## 6. Ligar os outros computadores e o telemóvel do Administrador

Em cada um: **Administrador → Configurações → Ligação online**, preencha os mesmos dados e escolha **É outro computador/telemóvel: receber os dados**. Depois entre de novo com o seu utilizador.

A ligação vale para todos os atalhos instalados nesse computador. Num computador onde só instalou um módulo (por exemplo, só a Tesouraria), instale também o atalho **Administrador**. Entre lá como **admin**, faça a ligação e feche. O atalho da Tesouraria passa a usar os dados partilhados.

## 7. Dar acesso aos pais

1. **Secretaria → App dos encarregados**.
2. Em cada encarregado, carregue em **Criar acesso**. Aparece um **PIN de 6 números**, que só é mostrado uma vez.
3. Imprima a carta (tem um código QR) ou envie a mensagem por WhatsApp. O link da carta **já leva a ligação**, por isso o pai só precisa do telefone e do PIN.
4. O pai pode mudar o PIN na app. Se o esquecer, carregue em **Novo PIN**.

---

## 8. Ligar o site do colégio

1. Em **Secretaria → Site do colégio → Publicar o site**, o sistema mostra uma linha começada por `window.SITE_CONFIG`.
2. Abra o ficheiro `site/config.js` no GitHub, carregue no lápis (editar), substitua o conteúdo por essa linha e carregue em **Commit changes**.
3. O site fica em `https://ffaustofortesKK.github.io/creche-atl-benival/colegio/site/`.

A linha leva só a chave pública. O site consegue ler o que está marcado como publicado e enviar sugestões e reclamações, e mais nada.

> Se já tinha corrido o `supabase.sql` antes, **corra-o outra vez** para acrescentar as funções do site, da foto e da galeria. Não apaga dados.

## Perguntas frequentes

**Os pais conseguem ver os dados de outras alunos?**
Não. A app dos pais não tem acesso direto à base de dados. Só consegue pedir os dados dos alunos associadas ao telefone desse encarregado. Ao fim de 5 PINs errados, o acesso fica bloqueado durante 15 minutos.

**E se a internet falhar?**
O sistema continua a funcionar no computador. As alterações ficam guardadas e são enviadas quando a internet voltar.

**Os pais recebem notificações no telemóvel?**
Recebem os alertas na app: entradas e saídas, compras, saldo esgotado, produtos bloqueados, eventos e avisos. Com a app aberta e as notificações ativadas (*Conta → Ativar notificações*), o telemóvel também mostra o aviso. Para avisos urgentes, a escola tem o botão de WhatsApp em *Secretaria → Avisos aos pais*.

**O projeto pode parar?**
No plano gratuito, um projeto sem uso durante vários dias pode ser colocado em pausa pelo Supabase. Com o uso diário do colégio isso não acontece. Se acontecer, entre em supabase.com e carregue em **Restore project**.

**Cópias de segurança**
Continue a usar **Administrador → Cópia de segurança → Descarregar cópia** de vez em quando.

## Professores (app do Professor)

Os telemóveis e computadores dos professores ligam-se como qualquer outro aparelho do colégio: em **Administrador → Configurações → ☁ Ligação online** (no aparelho do professor, entrando uma vez como Administrador) com o mesmo endereço, chave e conta do colégio, escolhendo **não** é o computador principal. Depois o professor entra na app com o **seu** utilizador e senha e só vê as suas turmas. As notas que lança chegam aos outros aparelhos e à app dos pais em segundos.

Este projeto é **separado** da creche: crie um projeto Supabase novo para o colégio e corra este `supabase.sql` nele (já inclui as notas e provas na app dos pais).
