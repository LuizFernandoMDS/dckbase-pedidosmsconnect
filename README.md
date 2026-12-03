# DCKBase

Abra esta pasta no VS Code com o Python 3 instalado. No menu **Terminal → Executar Tarefa**, escolha **DCKBase: iniciar servidor local**. Depois abra [127.0.0.1:8080](http://127.0.0.1:8080) no navegador.

No Windows, também pode iniciar pelo terminal:

```powershell
py -m http.server 8080 --bind 127.0.0.1
```

## Onde editar

| Local | Conteúdo |
| --- | --- |
| `index.html` | Interface do painel |
| `scripts/painel.js` | Cadastro, importação de planilhas e lógica geral do painel |
| `scripts/fluxo.js` | Etapas da portabilidade, prazos e notificações |
| `scripts/avisos.js` | Pós-venda, mensagens padrão e horário de envio |
| `scripts/auditorias.js` | Fila de auditoria, PDFs e resultados |
| `estilos/` | Aparência, temas e animações |
| `assets/` | Imagens, ícones e fontes |
| `consultores/` | Gerador de roteiros e PDF, com estrutura própria |

Para compartilhar, envie a pasta inteira. Para o gerador, a pasta `consultores/` pode ser servida separadamente. Planilhas são importadas pela interface e os registros ficam no navegador. Use o mesmo perfil e endereço local para acessar os dados existentes. O backup do painel reúne pedidos e solicitações. PDFs e registros de auditoria ficam no navegador de origem.

## Auditorias

Em **Auditorias**, filtre pelo recebimento ou pela data da ligação, incluindo atendimentos anteriores no histórico. O botão **Gerador de auditorias** abre a versão online. A gravação fica no sistema de origem, como o FlowSales. O backup JSON do painel não inclui auditorias nem PDFs.

### Operações e devolução de lotes

Em **Operações**, cadastre um pedido avulso ou importe a aba de uma planilha. Selecione linhas com a mesma próxima ação para registrar o resultado em lote. O painel registra o que foi feito no VivoCorp e guarda as tentativas por pedido.

Para devolver um lote, escolha-o em **Lote de origem** e clique em **Baixar devolução CSV**. O arquivo preserva as colunas de dados da aba importada e acrescenta o status atual das linhas vinculadas. Registros sem vínculo são sinalizados para revisão. O arquivo original permanece no computador de quem o enviou. A devolução reflete o estado no momento do download e pode ser aberta no Excel.

No painel de detalhes, use **Copiar resumo** para enviar um retorno ao solicitante ou **Exportar PDF** e escolha **Salvar como PDF** na janela de impressão.
