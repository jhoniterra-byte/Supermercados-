# Site de salgados brasileiros para festas, Mafra

Site de uma página, sem instalação: basta pôr esta pasta num alojamento. A pessoa diz quantos são, vê o que encomendar e quanto custa, ajusta as quantidades e envia o pedido já escrito pelo WhatsApp.

Para ver no computador: `python3 -m http.server` dentro da pasta e abrir `http://localhost:8000`.

## Antes de publicar

Está tudo em `index.html`, em texto normal.

| O quê | O que lá está agora | Onde |
|---|---|---|
| Nome da loja | Há Festa (provisório) | `<title>`, `.marca`, `.rodape-marca` |
| WhatsApp | 351000000000 | procurar e substituir em toda a página (4 ligações), mais o número escrito no rodapé |
| Email, morada, horário, NIF | exemplos | rodapé |
| Loja na Glovo | página inicial da Glovo | secção "É para hoje?" |
| Preços | exemplos | dentro de `<strong>` em cada produto |
| Mínimo, taxa, entrega grátis, antecedência | 15 €, 3 €, 40 €, 48 horas | valores com `data-regra` |
| Quantidades por pessoa | 12, 6 e 5 | valores com `data-regra`, em "Perguntas" |
| Localidades | 7 | `#localidades` (a lista da encomenda vem daqui) |
| Pagamento | MB WAY ou transferência | "Perguntas" |
| Alergénios | texto geral | "Perguntas": confirmar com os ingredientes reais |
| Aviso "Site em preparação" | visível | rodapé: apagar no fim |
| Imagem das partilhas | `img/partilha.jpg` | `og:image`: precisa do endereço completo (`https://…/img/partilha.jpg`) |

O `app.js` lê os preços e as regras da página, por isso cada valor muda-se num só sítio. As exceções são a frase "Contas feitas" no topo, que o `app.js` corrige ao abrir, e o nome dos botões "Juntar 25", que deve acompanhar o `data-lote` do produto.

## Imagens

São imagens 3D provisórias. Não são fotografias, nem os produtos da loja. Para trocar uma, basta gravar por cima com o mesmo nome, em WebP com fundo transparente:

- produtos: `img/<produto>-480.webp` e `-960.webp` (quadradas, vistas de cima)
- bolo: `img/bolo-720.webp` e `-1300.webp`
- caixa aberta: `img/caixa-720.webp` e `-1200.webp`
- caixa atada: `img/embrulho-480.webp` e `-900.webp`

## Animações

Estão em `animacao.js`; o site funciona sem esse ficheiro. Não correm em aparelhos com "reduzir movimento" ligado.

- As travessas chegam à mesa e as coxinhas caem na delas.
- O bolo monta-se quando aparece no ecrã. Tocar nas velas apaga-as.
- A caixa enche-se de salgados.
- Ao juntar um produto, as peças saltam para a encomenda.

O bolo, a caixa e as coxinhas usam peças soltas (`*-pecas.webp`, `*-pecas-base.webp`, `soltos.webp`) com as posições em `cenas.js`. Se trocar a imagem inteira de um destes três sem trocar as peças, tire o `data-cena` correspondente no `index.html`: fica a imagem parada, sem salto no fim.

## Pedidos para o Higgsfield

Usar a imagem atual de cada produto como referência, para manter a disposição e o ângulo.

Texto comum, depois da frase do produto:

> Photorealistic food photograph seen exactly from above. Hard midday sun from the upper left, one shadow falling to the lower right. Homemade look: small differences in size and colour, uneven browning, a few crumbs. Keep the tray, layout, camera and framing of the reference image. Transparent background. No text, no logos, no hands, no cutlery.

| Imagem | Frase do produto |
|---|---|
| coxinhas | Twenty-two Brazilian coxinhas, teardrop chicken croquettes with a fine golden breadcrumb crust, fanned in rings on a round stainless-steel tray with a white lace paper doily. |
| kibes | Brazilian kibes, torpedo-shaped fried bulgur and beef croquettes, dark brown and rough, in overlapping rows on an oval steel tray with a lace doily. |
| bolinhas | A pile of golden breaded cheese balls on a round steel tray with a lace doily. |
| risoles | Two rows of half-moon breaded risoles with crimped edges on an oval steel tray with a lace doily. |
| empadinhas | Small round Brazilian chicken pies with glossy egg-washed lids on a round steel tray with a lace doily. |
| esfihas | Small open Brazilian esfihas topped with seasoned minced beef, tomato and parsley on a round steel tray with a lace doily. |
| enroladinhos | Bite-size sausages wrapped in a spiral of golden bread dough on an oval steel tray with a lace doily. |
| paesqueijo | A pile of round golden Brazilian cheese breads with cracked, blistered crusts on a round steel tray with a lace doily. |
| brigadeiros | Brigadeiros covered in dark chocolate sprinkles, each in a small red paper cup, on a round steel tray. |
| beijinhos | White coconut beijinhos, each with one clove on top, in small pink paper cups on an oval steel tray. |
| cajuzinhos | Cajuzinhos, cashew-shaped peanut sweets rolled in sugar with half a peanut on top, in white paper cups on an oval steel tray. |
| bichosdepe | Pink strawberry brigadeiros rolled in fine sugar, in small red paper cups on a round steel tray. |
| cupcakes | Seven cupcakes with piped white, pink and chocolate frosting and sprinkles on a round steel tray with a lace doily. |
| mousses | Seven small cups of chocolate mousse, each with whipped cream and one raspberry, on a round steel tray with a lace doily. |
| caixa | An open white cardboard box with a pink and white checked lid lining, filled with neat rows of risoles, kibes, cheese balls and coxinhas. |
| embrulho | A closed white cardboard box tied with red and white baker's twine in a bow. |

O bolo é visto de frente:

> Photorealistic studio photograph at eye level of a pale pink buttercream birthday cake with glossy red berry glaze dripping down the sides, piped cream, strawberries, raspberries and blueberries, five striped candles, on a polished steel cake stand with a lace doily. Soft light from the upper left. Keep the shape, proportions and framing of the reference image. Transparent background. No text, no flames.

As chamas ficam de fora porque são desenhadas pelo site.
