# Acervo | Atualização de leitores

## Estado
Alterações locais sem commit, publicação ou execução SQL remota. Aplicar primeiro em ambiente isolado. O site atualizado depende das RPCs inclusive no login. Não publicar antes da homologação.

## Diagnóstico e arquitetura
O commit 092cf09 passou a ignorar leitores em acervo_session e no feed. A revisão ffda4f5 usava login em minúsculas seguido de .acervo@gmail.com, senha com #acv e segunda tentativa sem sufixo. O fluxo foi recuperado, inclusive para as antigas senhas de cinco caracteres. Novos cadastros na interface pedem oito ou mais, nome social e login de 3 a 20 letras. O sufixo público só existe por compatibilidade. Nenhuma conta ou senha foi migrada.

O cliente REST mantém acervo_session em localStorage ou sessionStorage, consulta Auth /user e confere o session_id no servidor. O papel salvo não autoriza ações. Web Locks serializa a rotação entre abas da mesma origem. Sem Web Locks, a fila só cobre a aba atual. Navegadores antigos podem precisar de suporte a AbortSignal.timeout. O feed continua público. Leitores autenticados voltam a usar perfil, salvos, curtidas e comentários. Publicações ficam restritas ao administrador.

## Arquivos
- Alterados html/login.html, css/login.css, js/login.js, js/auth.js, html/feed.html, js/feed.js, js/pwa.js e service-worker.js.
- Novos js/presence.js, js/admin.js, css/admin.css, supabase/migrations/20261222000100_readers.sql e IMPLEMENTATION_REPORT.md.
- Configuração, domínio, manifest, imagens, chave pública e SQL anteriores preservados.

## Dados e segurança
A migration fixa o UUID do administrador confirmado no momento da instalação. acervo_admin exige ainda sessão ativa. acervo_panel confere a autorização antes de consultar dados, usa parâmetros tipados e não retorna tokens. Tabelas privadas têm RLS e privilégios revogados. Políticas restritivas complementam as existentes em posts, profiles e saves. O painel usa textContent para valores externos e pagina 15 leitores e 20 eventos. Cache v4 pré-carrega arquivos estáticos e ignora RPC, autenticação e requisições externas. Respostas privadas não são gravadas pelo worker.

O painel considera contas atuais com o padrão legado de e-mail. A evolução é cumulativa das contas ainda existentes. Cadastro é obtido de auth.users. O último acesso anterior pode vir de last_sign_in_at. Primeiro login, histórico e contagens só cobrem eventos observados desde a instalação. Login significa criação de sessão no Auth fora da transação de cadastro. Outros métodos que criem sessões podem entrar na contagem. Renovação na mesma sessão e navegação não contam. Encerramento indica remoção da sessão pelo servidor, inclusive revogação ou limpeza. Logout sem rede só limpa o navegador. Entradas automáticas são sinais do cliente limitados a uma por sessão a cada cinco minutos. Horários e dias usam Recife.

A presença estima atividade por sessão. A primeira comunicação marca a entrada, depois somente interações atualizam a atividade. Abas visíveis enviam sinais a cada 30 segundos e no retorno. O banco consolida por sessão e usuário. A presença passa a inativa após um minuto sem interação e offline após cinco sem comunicação. Abas simultâneas podem gerar chamadas redundantes. Sinais do cliente podem ser simulados pelo próprio titular. Não usar como auditoria de autenticação.

## Testes locais executados
- V8 compilou os dez scripts incluindo o worker. git diff --check sem erros após correção de espaços.
- V8 com fetch, armazenamento e locks simulados passou nos casos de administrador, leitor com e sem sufixo, senha errada, cadastro, recuperação com UID e role adulterados, sessão revogada, logout, resposta 403 e duas instâncias concorrentes com uma renovação.
- Presença simulada enviou entrada automática e depois interação. A chamada em segundo plano não enviou outro sinal.
- Worker simulado registrou 22 entradas de instalação, removeu apenas v3 entre v3, v4 e cache independente e ignorou origem externa.
- Edge headless com arquivos locais e rede da aplicação simulada verificou alternância para cadastro, campos e largura horizontal a 492 e 375 px. Central isolada com dados fictícios exibiu 8 indicadores, 5 gráficos, uma linha e histórico. HTML no nome não criou imagem.

## Limites e homologação obrigatória
Sem psql no PATH e sem banco de teste configurado. SQL, triggers, autorização real, contagens, último login, histórico persistido e rotação real não foram executados. Também faltam instalação e atualização real do PWA, celulares físicos, múltiplos dispositivos, navegação completa, regressão de uploads, compartilhamento, push e interações no feed. A simulação de 403 não prova RLS.

1. Registrar a versão atual da Vercel e gerar backup do banco e das configurações de Auth. Usar ambiente de teste isolado com o mesmo esquema e contas fictícias. Não trocar a URL de produção no repositório.
2. No SQL Editor conferir auth.sessions, auth.users, profiles.id, saves.user_id, posts, profile_cards e profile_banners. Conferir as políticas em pg_policies e os grants de anon e authenticated. O repositório não contém o SQL v4 completo. Confirmar que as views públicas projetam somente dados públicos e continuam funcionando com as novas restrições. Conferir o trigger de criação de perfil para username e social_name. Não executar os SQL antigos em bloco.
3. Conferir por canal confiável o UUID da conta confirmada admin@acervo.app antes de instalar. Conferir o domínio das contas antigas. O esquema acervo_private deve permanecer fora dos schemas expostos. Revisar se a versão do Auth permite triggers em auth.sessions. Falhas nesses triggers podem impedir login ou logout.
4. Verificar se o provedor de senha permite cadastro imediato. E-mails Gmail sintéticos podem pertencer a terceiros. Não habilitar envio de confirmação ou recuperação a esses endereços. Antes da abertura pública, bloquear entrega de mensagens para aliases legados no provedor de envio, revisar recuperação e alteração de e-mail, limites de tentativas e proteção contra abuso. Não desativar proteções globais sem avaliação. Definir aviso de privacidade e retenção de eventos. Não há expurgo automático.
5. Executar primeiro 20261222000000_login.sql e testar o login. Somente depois executar uma vez 20261222000100_readers.sql inteiro no SQL Editor de teste. A transação exige administrador confirmado. Verificar UUID em acervo_private.config. Não conceder acesso direto ao esquema. Validar autenticação dos dois papéis e cadastro. Chamar acervo_panel com anon e leitor e exigir recusa. Verificar isolamento entre dois usuários, edição do próprio perfil, bloqueio de posts, troca de abas, renovação, logout e contagem após recarregar. Conferir datas Recife, gráficos, filtros, paginação, presença e retomada após suspensão.
6. Somente após aprovação, repetir backup, conferências e migration no projeto Supabase atual. Manter o mesmo domínio e chaves públicas. Nunca publicar service_role.

## Vercel e retorno
Após autorização, revisar o diff, versionar apenas os arquivos listados e gerar Preview no projeto existente com raiz estática atual. Usar ambiente isolado para testes de escrita. Conferir HTTPS, caminhos de assets, manifest, worker na raiz, atualização de v3 para v4 e reabertura com sessão preservada. Promover a versão verificada para produção somente com aprovação. Não limpar o armazenamento dos usuários.

Para voltar, restaurar o deployment anterior pelo painel da Vercel e conferir o worker após fechar e reabrir as abas. Se necessário publicar a versão anterior com um novo número de cache. O frontend anterior ignora leitores. Preservar tabelas privadas e eventos. Em caso de falha nos triggers, um DBA autorizado pode desabilitar acervo_registration em auth.users e acervo_session em auth.sessions com ALTER TABLE ... DISABLE TRIGGER, revogar EXECUTE das novas RPCs e revisar as políticas restritivas conforme o backup. Desabilitar os triggers interrompe o histórico. Não restaurar dados antigos sobre contas recentes.