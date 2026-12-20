# Nosso Pequeno Universo — Igor & Yasmin

Site de uma página só, feito em HTML/CSS/JS puro (sem build). Um diário digital vivo:
dois contadores que nunca param e um mural de cartas arrastáveis.

## Contadores
- "Se conhecemos há..." — desde a meia-noite de **13 de julho de 2026** (America/Sao_Paulo).
- "Desde aquele 15 de setembro..." — desde a meia-noite de **15 de setembro de 2026** (America/Sao_Paulo).
- Atualizam a cada segundo a partir de `Date.now()` (nunca por incremento artificial).

## Cartas
- Editor com autor (Igor/Yasmin), título opcional e texto de até 2000 caracteres.
- Ao guardar, a carta vira um cartãozinho de papel (4 aparências) jogado no mural em posição/rotação aleatórias.
- Arrastável com mouse e toque (Pointer Events), posição salva; duplo clique/toque abre ampliada.
- Menu por carta: abrir, editar, trocar aparência, trazer pra frente, excluir (modal próprio).
- Conteúdo do usuário sempre via `textContent` (nunca `innerHTML`).

## Persistência — importante
Hoje as cartas e preferências ficam no **localStorage do navegador**.
Isso significa: **não sincroniza entre celulares** — carta escrita no celular do Igor
não aparece no da Yasmin, e limpar os dados do navegador apaga as cartas.

A camada de storage (`LetterStore` em `script.js`) já está separada com interface
`getAll / create / update / delete / updatePosition`, pronta para trocar por um backend
(ex.: Supabase) no futuro sem mexer no resto do código. Para sincronizar de verdade,
o próximo passo é conectar um banco (Supabase) e implementar essa mesma interface com chamadas à API.

## Personalização
Painel (engrenagem): cor de fundo, cor de destaque, tamanho dos cartões,
partículas on/off, reorganizar mural e restaurar aparência (sem apagar cartas).
Preferências salvas em localStorage.

## Acessibilidade e performance
Mobile-first, sem overflow horizontal, labels/foco visível/aria, `prefers-reduced-motion`
respeitado (sem partículas nem animações), fontes via Google Fonts com `preconnect`.

## Publicação
Repo: `LessWeb066/nosso-pequeno-universo` · Netlify: `nosso-pequeno-universo.netlify.app`
(deploy contínuo da branch `main`, sem comando de build, pasta raiz).
