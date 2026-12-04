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

Em **Operações**, importe ou vincule o Excel de portabilidades. Atualize os resultados na planilha. O painel mostra as linhas dos lotes de acompanhamento, o histórico e as devolutivas por supervisor.

Em **Devolutiva por e-mail**, selecione a equipe e baixe o XLSX com a posição atual para anexar ao resumo diário.

No painel de detalhes, use **Copiar resumo** para enviar um retorno ao solicitante ou **Exportar PDF** e escolha **Salvar como PDF** na janela de impressão.

### Lotes com comunicação por e-mail

Importe a planilha com os cabeçalhos NR_PEDIDO, NR_LINHA, TP_SOLICITACAO e supervisor. Esse formato é reconhecido automaticamente. Somente as linhas classificadas como portabilidade entram no lote, com conferência inicial no VivoCorp. Use o filtro **Solicitante** para escolher a equipe, e use **Devolutiva por e-mail** para baixar a planilha dessa equipe.

Em **Devolutiva por e-mail**, escolha a data e o supervisor. O resumo conta a movimentação no dia do registro no DCKBase, com cada combinação de pedido e linha contada uma vez no total de tratativas. Cole o texto no e-mail e coloque o solicitante em cópia. Para uma negativa, use **Copiar aviso de negativa** no detalhe do pedido e registre a limpeza depois de abri-la no InfoB2B.

### Excel vinculado

Abra o painel em `http://127.0.0.1:8080` no Chrome e clique em **Vincular Excel**. Na primeira seleção, se o arquivo ainda não estiver no painel, confirme a importação. Enquanto a aba estiver aberta, o painel verifica a planilha aproximadamente a cada 2 segundos e também ao voltar para a janela. **Sincronizar agora** força uma leitura. Se o Brave não oferecer o vínculo, esse botão permite selecionar o XLSX salvo novamente. Se o Excel substituir o arquivo ou o navegador perder a permissão, vincule o arquivo novamente.

Na aba importada, acrescente os cabeçalhos **Situação atual**, **Data da tratativa**, **Previsão ou próximo retorno**, **Motivo** e **Hora da tratativa**. Use situações como **SMS enviado**, **SMS reenviado**, **Portada**, **Negada**, **Aguardando aceite**, **Pendente**, **Limpeza de SPN aberta** ou **Limpeza de SPN feita**. A data é obrigatória para alterações, o motivo para negativas e a hora para limpeza de SPN aberta. Use uma linha por pedido e número quando os resultados forem diferentes. Salve no Excel. O painel só lê a planilha e registra as mudanças reconhecidas; para novas linhas, importe o arquivo novamente.

A devolutiva usa a **Data da tratativa** nas movimentações sincronizadas. Para comunicar uma negativa imediatamente, selecione o pedido em Operações e use **Copiar aviso de negativa**. Na devolutiva diária, escolha a base, o supervisor e a data e use **Copiar e-mail**. Revise no e-mail corporativo e coloque o solicitante em cópia.

Se a leitura direta perder o arquivo após salvar, no Chrome use **Vincular pasta do Excel** depois da importação. Escolha a pasta que contém o XLSX. Se houver mais de uma planilha compatível, selecione a que será acompanhada. O painel guarda o vínculo neste perfil e endereço e consulta o arquivo pelo nome ao verificar alterações. Após reabrir, clique em **Sincronizar agora** se a leitura estiver aguardando autorização. Enquanto o painel estiver aberto, salve com Ctrl+S para publicar as alterações para o painel. A opção **Leitura manual** também permite selecionar um XLSX salvo.
