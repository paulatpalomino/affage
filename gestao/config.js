// Configuração do Supabase.
// Enquanto os dois campos estiverem vazios, o sistema abre em MODO DEMONSTRAÇÃO
// (dados de exemplo guardados só no navegador de quem abriu).
//
// Onde achar os valores: painel do Supabase > Project Settings > API Keys
// (ou o botão "Connect" no topo do projeto).
//  - supabaseUrl: algo como https://abcdefghijk.supabase.co
//  - supabaseKey: a chave "publishable" (começa com sb_publishable_) ou a antiga "anon".
// As duas podem ficar públicas no GitHub: quem protege os dados é a RLS do banco.
// NUNCA coloque aqui a chave "secret" nem a "service_role".
window.AFFAGE_CONFIG = {
  supabaseUrl: 'https://muhnlugafcvzgqgamcym.supabase.co',
  supabaseKey: 'sb_publishable_ckBcV3iHBzD0buZXMbrj4w_KGX3MjmP'
};
