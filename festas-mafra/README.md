# Site de salgados brasileiros para festas, Mafra

A pessoa monta as suas caixas, com os salgados e os molhos que quiser, ou diz quantos são e o site faz a conta. Escolhe o dia e a hora, deixa o nome e o telefone e paga com cartão pela SumUp. O negócio vê as encomendas pagas numa página própria.

| Pasta | O que tem |
|---|---|
| `site/` | as páginas: início, confirmação (`obrigado.html`), encomendas do negócio (`encomendas.html`) e condições de venda (`condicoes.html`) |
| `netlify/functions/` e `servidor/` | o servidor: cobra pela SumUp, guarda as encomendas e avisa |
| `testes/` | testes do servidor, com imitações da SumUp e do email |

## Em teste e aberto ao público

Enquanto está em teste, o site diz no cimo de cada página que as encomendas não contam e pede às pesquisas que não o mostrem. Para abrir ao público, depois de preencher o que falta na tabela de baixo e de ter as chaves verdadeiras:

1. apagar a linha `<aside class="faixa">` em `index.html`, `obrigado.html` e `encomendas.html`;
2. apagar `X-Robots-Tag` do primeiro bloco de `netlify.toml` (os das páginas de encomendas ficam);
3. publicar outra vez.

O `npm test` falha se só uma parte disto for feita, ou se o site abrir com alguma coisa "por preencher" ou "por confirmar".

## Pôr a funcionar

O projeto já existe na conta da Netlify. Foi criado por envio dos ficheiros, sem ligação a este repositório, e está em teste, com as chaves da conta de teste da SumUp. A 31 de dezembro de 2026 experimentou-se com a SumUp: pagar, um cartão recusado, sair sem pagar e encomendar outra vez. Falta ver essa encomenda em `/encomendas.html`, com a palavra-passe, e o passo 5. Sem chaves, quem tenta pagar lê que o pagamento não está disponível.

1. Na SumUp, nas definições de programador, criar uma conta de teste (*sandbox*) e uma chave dessa conta, em [me.sumup.com/settings/api-keys](https://me.sumup.com/settings/api-keys). Na conta de teste não se mexe em dinheiro.
2. Na Netlify, em *Project configuration → Environment variables*, guardar os valores da tabela.
3. Publicar outra vez: as variáveis só contam a partir da publicação seguinte.
4. Fazer uma encomenda com um [cartão de teste da SumUp](https://developer.sumup.com/online-payments/testing/), por exemplo 4200 0000 0000 0091, com qualquer validade futura e CVV, e confirmar que aparece em `/encomendas.html`. O 4000 0000 0000 0002 é recusado.
5. Trocar a chave e o código pelos da conta verdadeira, publicar outra vez e fazer uma encomenda pequena a sério. Devolve-se depois no painel da SumUp.

Para publicar, nesta pasta: `npx netlify-cli deploy --prod --site <nome do projeto>`. Se preferir que publique sozinho a cada alteração, ligue o projeto a este repositório na Netlify, com **Base directory** `festas-mafra`.

| Variável | O que é |
|---|---|
| `SUMUP_API_KEY` | a chave da SumUp (`sup_sk_…`), marcada como secreta |
| `SUMUP_MERCHANT_CODE` | o código de comerciante da mesma conta, parecido com `MK01A8C2`. O painel pode chamar-lhe *Merchant ID*. Segundo a ajuda da SumUp, aparece junto ao nome do negócio ([me.sumup.com](https://me.sumup.com)), no canto superior esquerdo |
| `PALAVRA_PASSE` | a palavra-passe de `/encomendas.html`, com 10 letras ou mais. Três ou quatro palavras ao acaso servem bem |
| `RESEND_API_KEY` e `EMAIL_ENCOMENDAS` | opcionais: um email por cada encomenda paga, pela [Resend](https://resend.com). Sem domínio próprio, só envia para o email com que se criou a conta |

Nenhum destes valores pode ficar escrito no repositório, que é público.

Se a SumUp responder `checkout_payments_not_allowed`, é preciso pedir-lhe que ligue os pagamentos online na conta.

## No dia a dia

- As encomendas pagas aparecem em `/encomendas.html`, com nome, telefone, produtos, dia, hora, morada e notas. Por baixo de cada caixa está o que o cliente escolheu para lá pôr.
- **Concluir** tira a encomenda da lista das que estão por entregar. Fica no fundo da página, onde se pode voltar atrás ou apagar.
- Para cancelar, devolver o dinheiro no painel da SumUp e carregar em **Concluir**.
- Os dados de cada encomenda apagam-se sozinhos 90 dias depois do dia marcado. As que não foram pagas apagam-se ao fim de dois dias. Se mudar estes prazos em `servidor/pagamento.mjs`, mude também `condicoes.html`.

## Antes de abrir ao público

As caixas, os molhos e as bebidas têm os nomes e os preços da loja Crunch & Dip na Glovo, lidos a 31 de dezembro de 2026. Os salgados por sabor, os docinhos e as outras sobremesas têm preços escolhidos nesse dia a partir do mercado (ver "De onde vêm os preços").

Os preços, as regras, o horário e as localidades estão só em `site/index.html`, em texto normal. A página e o servidor leem-nos de lá, por isso o valor cobrado é sempre o que o cliente vê.

| O quê | O que lá está agora | Onde |
|---|---|---|
| WhatsApp | 935 700 946 | as cinco ligações `wa.me/351935700946`, o número escrito no rodapé e `condicoes.html` |
| Morada | Rua Nossa Senhora da Paz, 5A, Mafra. **Falta o código postal** | rodapé (`#loja`) e `condicoes.html` |
| Dias e horas para entregar ou levantar | segunda a sábado, das 9h às 19h | rodapé, valores com `data-regra` |
| Email e NIF | preenchidos | rodapé (`#nif`) e `condicoes.html` |
| Nome legal de quem vende | **por preencher** | `condicoes.html`, "Quem vende" |
| Mudar ou cancelar | grátis até 48 horas antes | "Perguntas" e `condicoes.html` |
| Preços dos salgados por sabor e dos doces | escolhidos a partir do mercado | dentro de `<strong>` em cada produto |
| Embalagem e saco | não se cobram (na Glovo são 0,37 € e 0,10 €) | se quiser cobrá-los, somar ao preço das caixas |
| Mínimo sem caixas, entrega, antecedência | 15 €, 0,49 €, 48 horas | valores com `data-regra`. Para oferecer a entrega a partir de certo valor, escrever ao lado dela `, grátis a partir de <span data-regra="gratis">40 €</span>` |
| Bolo | 25 € o quilo, de 1 a 10 kg, de meio em meio quilo. Um quilo para 8 a 10 pessoas | preço em `data-regra="bolo"`; pesos em `data-min`, `data-max` e `data-passo`, na secção `#bolo`; pessoas em `data-regra="pp-bolo"`, nas "Perguntas" |
| Quantidades por pessoa | 12, 6 e 5 | valores com `data-regra`, em "Perguntas" |
| Localidades | Mafra | `#localidades`, separadas por vírgulas (a lista da encomenda vem daqui). A entrega custa o mesmo em todas |
| Alergénios | uma lista por produto, com o que estas receitas costumam levar: **confirmar com os ingredientes reais e os rótulos** | "Perguntas", linhas com `data-alergenios` |
| Selo "Powered by Netlify" | aparece no canto de baixo, por o plano ser gratuito. O botão da encomenda sobe para não ficar tapado | desliga-se em *Project configuration → General*, [de graça nas contas criadas até 29 de outubro de 2026](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/) |
| Limite do plano gratuito | [300 créditos por mês](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/), gastos por visitas e publicações. Se acabarem, o site para até ao mês seguinte | ver o consumo na conta da Netlify antes de abrir |
| Avisos "Site em teste" e "Site em preparação" | visíveis | cimo das páginas (ver "Em teste e aberto ao público") e rodapé: apagar no fim |
| Imagem das partilhas | `img/partilha.jpg` | `og:image`: precisa do endereço completo (`https://…/img/partilha.jpg`) |

## De onde vêm os preços

A entrega é a taxa que a Glovo mostrava na página da loja a 31 de dezembro de 2026, às 15h21, sem morada: 0,49 €. A Glovo só a mostra para Mafra, por isso as outras localidades saíram da lista.

Os preços que não estão na Glovo escolheram-se no mesmo dia, por comparação. Uma travessa de 25 salgados tem de custar menos do que a Box Amigos (13,90 €), que leva 25 e três molhos.

| Produto | Preço | Comparação |
|---|---|---|
| 25 coxinhas, kibes, bolinhas, risoles ou enroladinhos | 12 € | Pitty Salgados, Mafra, na Glovo: 25 por 14 €, 50 por 26 €, 100 por 50 €. [Meu Brasil Salgados](https://glovoapp.com/en/pt/lisboa/stores/meu-brasil-salgados), Lisboa: 100 por 36 €. [Uber Eats, Santarém](https://www.ubereats.com/pt-en/store/salgados-portugal/1ssAygXmRfi-2462wGQs1A): 50 por 25 €, 100 por 35 € |
| 25 empadinhas ou esfihas | 16 € | Mini empadas: [24 por 15,90 €](https://www.chefpanda.pt/produto/empadas-de-galinha/), [0,85 € cada](https://gudilicious.pt/loja/product/mini-empanadas-de-galinha/), [0,50 € cada](https://fornodecarnaxide.pt/produto/mini-empadas-de-galinha/). Não se encontraram preços de mini esfihas em Portugal |
| 25 pães de queijo | 11 € | Mini, congelados: [24 por 8,50 €](https://paodequeijodutra.pt/). Mini, prontos: [20 € o quilo](https://docealto.pt/pao-em-miniatura/2943-84807-pao-de-queijo-mini-kg.html) |
| 25 docinhos | 18 € | [Salgados Lisboa](https://www.salgadoslisboa.pt/sobremesas), Loures: 50 por 30 €, 100 por 55 €. [Brigadês](https://www.brigadesoficial.pt/loja/Brigadeiros-de-Festa-50-un-p408732587): 50 por 55 € |
| 6 cupcakes | 16 € | [2,80 € cada](https://ruivalente.pt/en/products/cupcake), [6 por 21 €](https://www.cakery.pt/en/product-page/cupcakes-6-unid-sortidos) |
| 6 mousses | 15 € | [2,60 € cada](https://docealto.pt/sobremesas-frescas/2310-mousse-de-chocolate-un.html), [12 por 32,90 €](https://www.chefpanda.pt/p/mousse-de-chocolate/) |

## Caixas à escolha

Cada pessoa escolhe o tamanho da caixa, os salgados e os molhos. O preço é o do tamanho, seja qual for a escolha. Uma caixa chega para encomendar; o mínimo só conta para encomendas sem caixas. Os molhos da lista de molhos são extras e pagam-se à parte.

| Para mudar | Onde, no `index.html` |
|---|---|
| Quantos salgados e quantos molhos leva cada tamanho | no texto da caixa, em `data-salgados` e `data-molhos` |
| De quantos em quantos se escolhem os salgados | `data-passo`: 5, e 2 na Individual. O número de salgados da caixa tem de se dividir por ele, senão escolhem-se um a um |
| Que salgados se podem escolher | a lista com `data-sabor`, na janela `#montar` |
| Que molhos se podem escolher | os produtos com `data-grupo="molhos"` |

Para acrescentar um salgado, juntar uma linha à lista, com o nome no plural, o mesmo nome na frase `#caixas-sabores` e duas imagens com fundo transparente: `img/mini-<sabor>.webp`, com cinco peças lado a lado (1240 × 248 px), e `img/mini-<sabor>-g.webp`, com duas maiores (800 × 400 px), para a Box Individual. O `npm test` diz se faltar alguma destas coisas. Para tirar um, apagar a linha e o nome na frase. Uma encomenda deixada a meio com esse salgado acerta-se sozinha.

A conta da festa enche-se com a caixa maior; o que falta vai na caixa mais pequena que chegue. Essas caixas levam um pouco de tudo e podem ser mudadas uma a uma na encomenda.

Para acrescentar outro produto, copiar um que já exista e mudar o `id`, o `data-id` e as imagens.

## Bolo ao quilo

Quem encomenda escolhe o peso e escreve o sabor (obrigatório), o tema e o que mais quiser. O bolo segue com o resto da encomenda e paga-se no site; o que se escreveu aparece na confirmação, na página do negócio e no email. Cada encomenda leva um bolo: para dois, escolhe-se o peso dos dois e explica-se nos pedidos. O formulário da página é o próprio bolo, por isso o que se muda nele muda-se logo na encomenda.

Por baixo da fotografia há sete bolos à escolha. Tocar num mostra-o e escreve o sabor, a não ser que a pessoa já tenha escrito outro. Para tirar um, apagar o seu botão `.bolo-opcao` no `index.html`. Para acrescentar um, copiar um botão, mudar o nome, o `data-bolo` e o `data-alt` (a descrição, para quem não vê), e juntar quatro imagens: `img/<data-bolo>-720.webp`, `-1300.webp`, `-mini.webp` e `-pecas.webp`, com as posições das peças em `cenas.js`. O `npm test` diz o que faltar. Sem as peças o bolo aparece na mesma, mas não se monta.

## Valores que mudam em dois sítios

Três coisas acompanham os preços à mão: a frase "Contas feitas" no topo e o preço do bolo de 2 kg, que o `app.js` corrige ao abrir, e o nome dos botões "Juntar 25", que deve ser igual ao `data-lote` do produto.

## Como se paga

1. `POST /api/pagar` verifica a encomenda com as mesmas regras da página (`site/regras.js`), abre um pagamento na SumUp e guarda a encomenda como `por-pagar`.
2. O cliente paga na página da SumUp, que fica aberta 30 minutos. O cartão nunca passa por este site.
3. A SumUp avisa `/api/sumup`. O aviso não chega como prova: o servidor pergunta à SumUp se foi pago e confere o valor. A página de confirmação e uma tarefa de hora a hora (`arrumar`) fazem a mesma pergunta, para o caso de o aviso se perder.
4. As encomendas ficam no armazenamento da Netlify (Blobs), na União Europeia. O servidor corre nos Estados Unidos, porque o plano gratuito não deixa escolher; `condicoes.html` di-lo. Num plano pago, juntar `region: 'fra'` ao `config` de cada função e tirar essa frase: o `npm test` confirma que as duas coisas batem certo.

Para testar o servidor: `npm install` e `npm test`, com Node 22 ou mais recente. Para correr o site completo no computador: `npx netlify-cli dev`.

## Imagens

Foram geradas com inteligência artificial no Higgsfield. Não são fotografias dos produtos da loja: convém trocá-las por fotografias reais, ou confirmar que o que se entrega é parecido. O rodapé diz "Imagens ilustrativas".

Para trocar uma, basta gravar por cima com o mesmo nome, em WebP com fundo transparente:

- produtos e caixas: `img/<produto>-480.webp`, `-640.webp` e `-960.webp` (quadradas, vistas de cima)
- caixas vazias, para montar: `img/vazia-<caixa>-760.webp` e `-1400.webp`
- peças para montar: `img/mini-<sabor>.webp`, `img/mini-<sabor>-g.webp` e `img/taca-<molho>.webp` (460 px)
- molhos: `img/molho-<sabor>.webp` (600 px)
- bebidas: `img/bebida-<nome>.webp` (360 px)
- bolos: `img/bolo-720.webp` e `-1300.webp`, e o mesmo para `bolo-brigadeiro`, `bolo-morango`, `bolo-ananas`, `bolo-floresta`, `bolo-doce` e `bolo-confetis`; as miniaturas acabam em `-mini.webp`
- caixa aberta: `img/caixa-720.webp` e `-1200.webp`
- caixa atada: `img/embrulho-480.webp` e `-900.webp`

O lugar de cada peça dentro das caixas vazias está em `lugares.js`, em frações da imagem. Se a fotografia de uma caixa vazia mudar de forma, esses números têm de ser refeitos. Uma caixa que não esteja nesse ficheiro escolhe-se na mesma, só não se vê a encher.

Os originais, com 2048 px de lado, estão na conta do Higgsfield. O da caixa aberta tem cartão branco: o kraft foi pintado depois.

## Animações

Estão em `animacao.js`; o site funciona sem esse ficheiro. Não correm em aparelhos com "reduzir movimento" ligado.

- As travessas chegam à mesa e as coxinhas caem na delas.
- O bolo monta-se quando aparece no ecrã. Tocar nas velas apaga-as.
- Os sete bolos passam um a um no mesmo prato: o que lá está sobe e o seguinte monta-se. Param quando se escolhe um, quando se começa a preencher o formulário ou no botão de parar.
- A caixa enche-se de salgados.
- Ao montar uma caixa, cada salgado voa da lista para o seu lugar.
- Ao juntar um produto ou uma caixa, as peças saltam para a encomenda.

O bolo, a caixa e as coxinhas usam peças recortadas das próprias imagens (`*-pecas.webp`, `*-pecas-base.webp`, `soltos.webp`), com as posições em `cenas.js`. Se trocar a imagem inteira de um destes três sem trocar as peças, tire o `data-cena` correspondente no `index.html`: fica a imagem parada, sem salto no fim.

## Pedidos para o Higgsfield

Para repetir uma imagem ou acrescentar um produto com o mesmo aspeto: modelo automático, 2K, formato 1:1, PNG com fundo transparente (0,75 créditos cada). Usar como referência a fotografia das coxinhas, para travessas redondas, ou a dos kibes, para as ovais. Texto, com a frase do produto no lugar indicado:

> This is the next photo of the same shoot as Image 1. Keep from Image 1 the same polished stainless-steel tray at the same size and position in the frame, the same white lace paper doily, the same straight-down camera, and the same hard sun from the upper left with short crisp shadows falling to the lower right. Take away all the food and put in its place: **[frase do produto]** Everything is in sharp focus, with true-to-life colour, natural texture and the small irregularities of food made by hand. The tray is isolated on a transparent background: only the tray and its food. No text, no logo, no hands, no cutlery, no napkins, no garnish.

| Imagem | Travessa | Frase do produto |
|---|---|---|
| coxinhas | redonda | Twenty-two coxinhas de frango in neat concentric rings with their pointed tips toward the centre: teardrop-shaped fried chicken croquettes about five centimetres long, with a plump round base, a pinched pointed tip and a crisp rough breadcrumb crust, uneven golden to amber browning. |
| bolinhas | redonda | About thirty bolinhas de queijo, Brazilian cheese balls: round bite-size croquettes about three and a half centimetres across with a fine golden breadcrumb crust, heaped into a generous low pyramid in the middle of the tray, with some of the doily still showing around it. One ball near the top is broken open and shows white melted cheese stretching between the halves. |
| kibes | oval | Twenty-four kibes in three neat rows that overlap slightly: Brazilian fried croquettes of bulgur wheat, minced beef and mint, shaped like small torpedoes about seven centimetres long and pointed at both ends, deep brown, with a rough crunchy surface where the wheat grains show. |
| risoles | oval | Eighteen risoles, Brazilian fried turnovers. Each one is a plump half-moon about seven centimetres long, folded over a filling, with one straight side and one curved side whose edge is pinched shut, covered in a fine crisp breadcrumb crust fried to an even golden brown. They lie flat in two neat rows, each piece leaning slightly over the next, all curving the same way. |
| empadinhas | redonda | Nineteen empadinhas de frango, Brazilian mini chicken pies. Each one is a small round shortcrust pie about five centimetres across with fluted sides and a closed, slightly domed pastry lid sealed around the edge, brushed with egg yolk so the lid is glossy and golden brown, a little darker in the middle, while the crumbly edge stays paler. They stand upright in neat rings, one in the centre, six around it and twelve outside, almost touching and not piled up. |
| esfihas | redonda | Twelve esfihas abertas de carne, the small open meat flatbreads sold in Brazil. Each one is a round of soft bread dough about eight centimetres across with a puffed, golden-brown rim; the middle is covered to the rim with a thin juicy layer of cooked minced beef mixed with finely diced tomato and onion. They lie flat in neat rings, three in the centre and nine around them, close together and not piled up. |
| enroladinhos | oval | Twenty-four enroladinhos de salsicha, Brazilian party sausage rolls. Each one is a small cocktail sausage about six centimetres long wrapped in a spiral of soft bread dough, baked and brushed with egg so the dough is puffed, glossy and golden brown, with the reddish tip of the sausage showing at both ends. They lie side by side in three neat rows, close together and not piled up. |
| paesqueijo | redonda | About twenty-six pães de queijo, Brazilian cheese breads. Each one is a round puffed roll about four and a half centimetres across with a thin, smooth crust that is finely cracked, pale creamy yellow with uneven golden toasted patches. They are heaped into a generous low pyramid in the middle of the tray, with some of the doily still showing around it. One roll near the top is torn open and shows its stretchy, airy, pale yellow cheese crumb. |
| brigadeiros | redonda | Thirty-seven brigadeiros, the Brazilian chocolate fudge sweets. Each one is a small ball about three centimetres across, completely covered in short dark-brown chocolate sprinkles that catch the sun, and sits in its own small fluted paper cup in deep wine red. They stand in neat rings, close together with their paper cups touching, and not piled up. |
| beijinhos | oval | About thirty beijinhos de coco, the Brazilian coconut fudge sweets. Each one is a small ivory-white ball about three centimetres across, rolled in fine shredded coconut, with a single dried clove pressed into the top like a little star, and sits in its own small fluted paper cup in deep raspberry pink. They stand in neat staggered rows that follow the oval, close together with their paper cups touching, and not piled up. |
| cajuzinhos | oval | About twenty-six cajuzinhos, the Brazilian peanut sweets shaped like tiny cashew fruits. Each one is a small tapered teardrop about four centimetres long, moulded by hand from sweet ground-peanut paste, light caramel brown, rolled in fine sugar that glints in the sun, with half a roasted peanut pressed into its wider end. Each lies on its side in its own small fluted white paper cup. They sit in neat staggered rows that follow the oval, close together and not piled up, most of them pointing the same way. |
| bichosdepe | redonda | Thirty-seven bichos-de-pé, the Brazilian strawberry fudge sweets. Each one is a small ball about three centimetres across, strawberry pink all the way through, rolled in clear granulated sugar whose crystals sparkle in the sun, and sits in its own small fluted white paper cup. They stand in neat rings, close together with their paper cups touching, and not piled up. |
| cupcakes | redonda | Seven cupcakes standing upright and seen from directly above, one in the centre and six around it, almost touching. Each cupcake is about seven centimetres across in a fluted paper case in deep wine red and carries a generous swirl of piped buttercream made with a star nozzle. The centre one has strawberry-pink cream; around it, vanilla-white and chocolate-brown swirls alternate. A few tiny coloured sugar sprinkles are scattered over the creams. |
| mousses | redonda | Seven small round clear-glass dessert cups of chocolate mousse, seen from directly above, one in the centre and six around it, almost touching. Each cup is about seven centimetres across and filled almost to the rim with airy dark chocolate mousse whose surface shows tiny bubbles. On top of each sits one small rosette of whipped cream, one fresh raspberry leaning against it and a few curls of dark chocolate. |

### Caixas, molhos e bebidas

As caixas usam como referências a caixa aberta, as coxinhas e as bolinhas de queijo. Texto da Box Amigos; nas outras mudam a largura da caixa, as filas e os molhos (50 e 4, 15 e 2, 8 e 1):

> This is the next photo of the same shoot as Images 1 to 3, with the same straight-down camera and the same hard sun from the upper left with short crisp shadows falling to the lower right. Two of the snacks are the same: the teardrop coxinhas of Image 2 and the round cheese balls of Image 3, here in a smaller bite size. The photo shows the bottom half of one takeaway box seen from directly above: a shallow open tray of brown kraft cardboard, a little wider than it is tall, with thin straight walls, its lid taken off. It is lined with plain white greaseproof paper that is slightly crinkled and stands up a little along the walls. On the left, twenty-five bite-size fried snacks, each about four centimetres long, lie in five neat horizontal rows of five, side by side, none on top of another. Each row is one kind, five pieces. From top to bottom: five coxinhas with their points up; five dark-brown beef croquettes, short upright cylinders with rounded ends and a coarse crunchy crumb; five round cheese balls; five golden cod croquettes, the same cylinder shape in a lighter golden crumb; five mini pastéis, square pillows of fried pastry with a blistered golden skin and crimped edges. On the right, in one vertical column with even gaps, stand three small round clear plastic dip cups without lids, all the same size, each filled to just below the rim. From top to bottom: creamy white garlic mayonnaise flecked with chopped chives; smooth orange-yellow cheddar sauce dusted with smoked paprika; glossy dark-brown barbecue sauce. The box is isolated on a transparent background: only the box and what is in it. No text, no logo, no label, no sticks, no hands, no napkins, no garnish.

Os quatro molhos vêm de uma só imagem e as cinco bebidas de outra, cortadas depois. A referência é a fotografia das coxinhas:

> Four identical small round bowls of plain white glazed porcelain with a thin rim, seen from directly above, in a square of two by two with a wide gap between them. Each bowl is filled almost to the rim with a different homemade dip, its surface softly swirled with the back of a spoon: creamy off-white garlic mayonnaise with chopped chives and cracked black pepper; velvety orange-yellow cheddar sauce with smoked paprika sprinkled across it; glossy, very dark brown American barbecue sauce; shiny, translucent amber-orange sweet-and-sour jelly with fine strips of orange peel, tiny cubes of apple and flecks of red chilli.

> Five identical round tumblers of cold drink seen from directly above, each in the middle of its own round white paper lace doily, three in the top row and two in the bottom row, with wide gaps: cola; guaraná soda; lemon iced tea with one thin slice of lemon; peach iced tea with two thin wedges of ripe peach; still water. All with ice cubes. No straws, no bottles, no cans, no logo.

Para montar as caixas no site há mais sete imagens. Quatro são as próprias caixas esvaziadas, cada uma feita a partir da sua fotografia; muda só a conta do que se tira (*fifty snacks, all four dip cups* na Festa):

> Edit Image 1: take everything out of the box, all twenty-five snacks, all three dip cups and every crumb. What is left is the same box, empty and clean: the same brown kraft cardboard walls and the same white greaseproof paper lining the bottom, lying flat and only slightly crinkled, evenly lit by the sun, with just the thin crisp shadow that the top wall and the left wall throw on the paper. Keep unchanged: the shape, size and position of the box in the frame, the kraft cardboard and its folded corners, the way the paper stands up a little along the walls, the straight-down camera, the hard sun from the upper left, the sharp focus and the transparent background. The paper is clean and dry, without grease stains or marks where the food was. No text, no logo, no other objects.

A quinta tem seis salgados soltos, cinco de cada, para recortar. As referências são a Box Amigos e a Box Individual:

> This is the next photo of the same shoot as Images 1 and 2, with the same straight-down camera and the same hard sun from the upper left modelling each piece. The snacks from the boxes have been taken out and laid out one by one, like a specimen chart, so that each can be cut out on its own. Thirty bite-size snacks, each about four centimetres long, in six horizontal rows of five. There is a wide empty gap, almost as wide as a snack, on every side of every piece: no piece touches or overlaps another. Each row is one kind, and each of the five pieces in a row is slightly different from its neighbours, as food made by hand is. From top to bottom: Row 1: five coxinhas, teardrop-shaped fried chicken croquettes with a plump round base and a pointed tip, all with their points up, in a crisp golden breadcrumb crust. Row 2: five beef croquettes, short upright cylinders with rounded ends and a coarse crunchy dark-brown crumb. Row 3: five round cheese balls in a fine golden breadcrumb crust. Row 4: five cod croquettes, the same short upright cylinders in a lighter golden crumb with a few tiny flecks of parsley. Row 5: five mini meat pastries, square pillows of fried pastry with a blistered golden skin and crimped edges. Row 6: five mini sausage rolls in puff pastry, short upright rolls about four centimetres long: golden, glossy, flaky puff pastry wrapped once around a small cocktail sausage, with the reddish end of the sausage just showing at the top and at the bottom, brushed with egg and dotted with a few sesame seeds. All thirty pieces are fully visible inside the frame and in sharp focus, with true-to-life colour and natural texture. They are cut out cleanly on a transparent background: only the thirty snacks, with no tray, no paper, no plate and no cast shadow around them. No text, no logo, no hands, no sauce, no garnish.

As outras duas são os kibes e os risoles. Para acrescentar um salgado que já esteja na ementa, usar como referências a fotografia dele e a dos salgados soltos, para ficar igual ao da ementa. Foi assim com os risoles:

> This is the next photo of the same shoot as Images 1 and 2, with the same straight-down camera and the same hard sun from the upper left modelling each piece. Five of the risoles from the tray in Image 1 have been taken off the tray and laid out one by one in a single horizontal row, spaced like the snacks in Image 2, so that each can be cut out on its own. There is a wide empty gap, almost as wide as a piece, between them: no piece touches or overlaps another. The five pieces are exactly the same food as in Image 1: plump Brazilian risoles, folded over a filling into a half-moon, completely covered in a fine sandy breadcrumb crust fried to an even golden orange-brown. The crust runs smoothly over the whole piece right to its rim; the curved edge is simply pressed shut, a thin smooth seam with only faint finger marks. Each one stands upright in the frame like a letter D turned around: the curved side on the left, the straight side on the right, one tip at the top and one tip at the bottom. Each piece is as tall in the frame as one of the coxinhas in the top row of Image 2. Each of the five is slightly different from its neighbours in outline, browning and crumb, as food made by hand is. Everything is in sharp focus, with true-to-life colour, natural texture and the small irregularities of food made by hand. The snacks are isolated on a transparent background: only the five risoles. No tray, no doily, no plate, no paper, no cast shadows on the ground, no text, no logo, no other objects.

Nos kibes, a única referência foi a fotografia dos salgados soltos e a frase da fila foi *five mini kibes, Brazilian fried croquettes of bulgur wheat, minced beef and mint. Each one is a small plump torpedo about four centimetres long, standing upright in the frame, widest in the middle and pointed at both ends, deep reddish brown, with a rough crunchy surface where the wheat grains show*. As peças foram depois reduzidas até ficarem da altura de uma coxinha.

Os seis bolos novos são o primeiro com outra massa e outra decoração. O modelo muda só o que se pede, por isso o prato e as velas ficam no mesmo sítio, ao pixel, e os bolos podem trocar-se com uma animação. A referência é a fotografia do primeiro bolo, e o pedido é sempre este, com a descrição de cada um:

> Edit Image 1: replace the pink cake and all its decoration with another birthday cake, *[the cake]*. The new cake is real food made by hand in a good neighbourhood bakery, with small irregularities, true-to-life colour, natural texture and sharp focus. It has exactly the same height, the same width and the same position as the pink one. Keep unchanged: the five candles with their spiral stripes and dark wicks, standing in exactly the same places and rising to exactly the same height; the white lace paper doily; the steel cake stand; their exact size and position in the frame; the camera angle; the light direction; and the transparent background. No flames, no text, no other objects.

Depois pede-se cada bolo sem a decoração de cima, com o próprio bolo como referência: *Edit Image 1: take away the five candles and [the decoration on top]. The top of the cake is now only [the plain covering], one even surface that reaches right to the edge. Keep unchanged: [everything else]*. A diferença entre as duas fotografias são as peças que caem na animação.
