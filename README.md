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

## Persistência — cartas sincronizadas (Supabase)
As cartas ficam numa tabela `letters` do **Supabase** (projeto
`fnimyzvwhmexgdkcskft`), acessada via REST com `fetch` puro, sem biblioteca.
A chave no `script.js` é a **anon key pública**, protegida pelas policies RLS
da tabela (leitura/escrita liberadas só nessa tabela).

- Ao abrir, o site busca as cartas na nuvem; criar/editar/excluir e arrastar
  (posição com debounce de 600ms) salvam direto no banco.
- **Polling a cada 15s**: carta nova do outro aparece sem recarregar a página
  (sem mexer em carta sendo arrastada/editada nem em menu/modal aberto).
- **Offline**: o localStorage guarda um espelho das cartas e uma fila de
  operações pendentes (`npu-pendentes-v1`); sem internet, um aviso discreto
  aparece embaixo do mural e tudo sincroniza quando a conexão voltar.
- **Migração**: na primeira abertura em cada celular, as cartas que só existiam
  no localStorage são enviadas pro banco uma única vez (flag `npu-migrado-v1`,
  sem duplicar as que já estão lá).
- Preferências de aparência continuam só no localStorage de cada celular.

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
