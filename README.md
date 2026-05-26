# Estoque Floricultura

Aplicativo local/offline para controle de estoque de floricultura, em português brasileiro. Ele funciona como um ERP simples: cadastra produtos, controla entradas e saídas, monta produtos compostos e desconta automaticamente os itens usados ao finalizar uma venda.

## Recursos

- Cadastro completo de produtos com categoria, SKU, estoque, unidade, custo, venda, fornecedor, foto, mínimo e localização.
- Categorias prontas para plantas, cachepôs, cestas, flores de corte, embalagens, pelúcias, chocolates, biscoitos, bebidas e itens diversos.
- Movimentação de estoque com entrada, saída manual e inventário.
- Histórico de movimentações e alertas de estoque baixo.
- Produtos compostos como buquês, cestas, kits, arranjos e combinações de planta + cachepô + embalagem.
- Venda com busca, carrinho, forma de pagamento e baixa automática do estoque.
- Bloqueio de venda quando algum item da composição está sem estoque suficiente.
- Dashboard com estoque total, itens críticos, vendas do dia e mais vendidos.
- Cadastro de fornecedores e clientes.
- Relatórios financeiros básicos e exportação CSV compatível com Excel.
- Impressão de etiquetas pelo navegador.
- Login local simples.
- Tema claro e escuro.
- Backup automático diário e backup manual.

## Tecnologias

- Backend local com Node.js usando apenas módulos nativos.
- Banco local embutido em JSON no arquivo `database/floricultura-db.json`.
- Frontend moderno em HTML, CSS responsivo e JavaScript ES Modules.
- Sem internet, APIs externas, Firebase ou serviços pagos.

## Como executar

1. Instale o Node.js em uma versão atual.
2. Abra o terminal na pasta do projeto.
3. Execute:

```bash
npm start
```

4. Acesse no navegador:

```text
http://localhost:3000
```

Login inicial:

```text
Usuário: admin
Senha: admin123
```

## Estrutura

```text
backend/
  server.js                 Servidor local, API, persistência e regras de estoque
database/
  seed.json                 Dados iniciais de exemplo
  floricultura-db.json      Banco local gerado na primeira execução
  backups/                  Backups automáticos e manuais
frontend/
  index.html                Entrada do app
  styles.css                Interface responsiva, temas claro/escuro
  app.js                    Telas, fluxos e interações
  components/ui.js          Helpers de interface
  services/api.js           Cliente da API local
assets/                     Espaço para imagens e arquivos futuros
reports/                    Espaço para relatórios gerados futuramente
```

## Banco de dados

Na primeira execução o sistema copia `database/seed.json` para `database/floricultura-db.json`.

Para recriar o banco com os dados de exemplo:

```bash
npm run seed
```

Esse comando substitui o banco atual. Faça backup antes se houver dados reais.

## Como a baixa automática funciona

Produtos simples vendidos no carrinho descontam a própria quantidade do estoque.

Produtos compostos descontam todos os itens da composição. Exemplo: se um buquê usa 12 rosas, 3 papéis e 0,15 rolo de fita, vender 2 buquês desconta 24 rosas, 6 papéis e 0,3 rolo de fita.

Antes de finalizar a venda, o backend valida todo o carrinho. Se qualquer item estiver insuficiente, a venda é bloqueada e a tela mostra quais produtos precisam de reposição.

## Exportação e etiquetas

Em `Relatórios`, use:

- `Exportar produtos CSV`
- `Exportar vendas CSV`
- `Imprimir etiquetas`

Os arquivos CSV podem ser abertos no Excel ou LibreOffice.

## Backup

O sistema cria uma cópia diária em `database/backups/` ao iniciar. Também é possível gerar backup manual em `Ajustes`.

## Expansão futura

O projeto foi organizado para receber novas telas, relatórios, permissões, integração com impressora térmica, migração para SQLite e empacotamento Electron sem alterar a lógica principal de estoque.
