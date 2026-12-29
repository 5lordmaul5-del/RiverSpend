// RiverSpend shared language system. Active UI languages: it en es fr de pt.
// Other codes are listed for future phases; they fall back to English honestly.
export const RS_LANGUAGES = [
  ['it','🇮🇹 Italiano'],['en','🇬🇧 English'],['es','🇪🇸 Español'],['fr','🇫🇷 Français'],['de','🇩🇪 Deutsch'],['pt','🇵🇹 Português'],
  ['ar','🇸🇦 العربية'],['zh','🇨🇳 中文'],['ja','🇯🇵 日本語'],['hi','🇮🇳 हिन्दी'],['ru','🇷🇺 Русский'],['tr','🇹🇷 Türkçe'],
  ['ko','🇰🇷 한국어'],['nl','🇳🇱 Nederlands'],['pl','🇵🇱 Polski'],['uk','🇺🇦 Українська'],['ro','🇷🇴 Română'],['el','🇬🇷 Ελληνικά']
];
export const RS_ACTIVE_LANGUAGES = ['it','en','es','fr','de','pt'];
export const RS_LANGUAGE_NAMES = {it:'italiano',en:'English',es:'español',fr:'français',de:'Deutsch',pt:'português'};
const T = {
  language:{it:'Lingua',en:'Language',es:'Idioma',fr:'Langue',de:'Sprache',pt:'Idioma'},
  languageNote:{it:'Lingua di tutto RiverSpend su questo telefono. I messaggi delle persone non vengono tradotti senza il tuo tocco.',en:'Language for all RiverSpend on this phone. People’s messages are never translated without your tap.',es:'Idioma de todo RiverSpend en este teléfono. Los mensajes nunca se traducen sin tu toque.',fr:'Langue de tout RiverSpend sur ce téléphone. Les messages ne sont jamais traduits sans votre touche.',de:'Sprache für ganz RiverSpend auf diesem Telefon. Nachrichten werden nie ohne dein Tippen übersetzt.',pt:'Idioma de todo o RiverSpend neste telemóvel. As mensagens nunca são traduzidas sem o teu toque.'},
  settings:{it:'Impostazioni SpaceSignals',en:'SpaceSignals settings',es:'Ajustes de SpaceSignals',fr:'Réglages SpaceSignals',de:'SpaceSignals-Einstellungen',pt:'Definições SpaceSignals'},
  notifications:{it:'Notifiche',en:'Notifications',es:'Notificaciones',fr:'Notifications',de:'Benachrichtigungen',pt:'Notificações'},
  enableAlerts:{it:'Attiva avvisi',en:'Enable alerts',es:'Activar avisos',fr:'Activer les alertes',de:'Hinweise aktivieren',pt:'Ativar avisos'},
  alertsOn:{it:'Avvisi attivi',en:'Alerts on',es:'Avisos activos',fr:'Alertes actives',de:'Hinweise aktiv',pt:'Avisos ativos'},
  profile:{it:'Profilo',en:'Profile',es:'Perfil',fr:'Profil',de:'Profil',pt:'Perfil'},
  privacy:{it:'Privacy',en:'Privacy',es:'Privacidad',fr:'Confidentialité',de:'Datenschutz',pt:'Privacidade'},
  calls:{it:'Chiamate',en:'Calls',es:'Llamadas',fr:'Appels',de:'Anrufe',pt:'Chamadas'},
  videoCall:{it:'Videochiamata',en:'Video call',es:'Videollamada',fr:'Appel vidéo',de:'Videoanruf',pt:'Videochamada'},
  call:{it:'Chiama',en:'Call',es:'Llamar',fr:'Appeler',de:'Anrufen',pt:'Ligar'},
  answer:{it:'Rispondi',en:'Answer',es:'Responder',fr:'Répondre',de:'Annehmen',pt:'Atender'},
  decline:{it:'Rifiuta',en:'Decline',es:'Rechazar',fr:'Refuser',de:'Ablehnen',pt:'Recusar'},
  incomingCall:{it:'Chiamata in arrivo',en:'Incoming call',es:'Llamada entrante',fr:'Appel entrant',de:'Eingehender Anruf',pt:'Chamada recebida'},
  endCall:{it:'Termina',en:'End',es:'Finalizar',fr:'Terminer',de:'Beenden',pt:'Terminar'},
  mute:{it:'Silenzia',en:'Mute',es:'Silenciar',fr:'Couper le son',de:'Stumm',pt:'Silenciar'},
  send:{it:'Invia',en:'Send',es:'Enviar',fr:'Envoyer',de:'Senden',pt:'Enviar'},
  writeMessage:{it:'Scrivi un messaggio…',en:'Write a message…',es:'Escribe un mensaje…',fr:'Écrivez un message…',de:'Nachricht schreiben…',pt:'Escreve uma mensagem…'},
  search:{it:'Cerca',en:'Search',es:'Buscar',fr:'Rechercher',de:'Suchen',pt:'Pesquisar'},
  chats:{it:'Chat',en:'Chats',es:'Chats',fr:'Discussions',de:'Chats',pt:'Conversas'},
  newChat:{it:'Nuova chat',en:'New chat',es:'Nuevo chat',fr:'Nouvelle discussion',de:'Neuer Chat',pt:'Nova conversa'},
  createGroup:{it:'Crea gruppo',en:'Create group',es:'Crear grupo',fr:'Créer un groupe',de:'Gruppe erstellen',pt:'Criar grupo'},
  share:{it:'Condividi',en:'Share',es:'Compartir',fr:'Partager',de:'Teilen',pt:'Partilhar'},
  close:{it:'Chiudi',en:'Close',es:'Cerrar',fr:'Fermer',de:'Schließen',pt:'Fechar'},
  save:{it:'Salva',en:'Save',es:'Guardar',fr:'Enregistrer',de:'Speichern',pt:'Guardar'},
  translate:{it:'Traduci',en:'Translate',es:'Traducir',fr:'Traduire',de:'Übersetzen',pt:'Traduzir'},
  gifts:{it:'Regali del Fiume',en:'River Gifts',es:'Regalos del Río',fr:'Cadeaux du Fleuve',de:'Fluss-Geschenke',pt:'Presentes do Rio'},
  ancientAlphabets:{it:'Alfabeti Antichi SpaceSignals',en:'SpaceSignals Ancient Alphabets',es:'Alfabetos Antiguos SpaceSignals',fr:'Alphabets Anciens SpaceSignals',de:'SpaceSignals Alte Alphabete',pt:'Alfabetos Antigos SpaceSignals'},
  area51:{it:'AREA51 · Strumenti speciali',en:'AREA51 · Special tools',es:'AREA51 · Herramientas especiales',fr:'AREA51 · Outils spéciaux',de:'AREA51 · Spezialwerkzeuge',pt:'AREA51 · Ferramentas especiais'},
  compass:{it:'Bussola',en:'Compass',es:'Brújula',fr:'Boussole',de:'Kompass',pt:'Bússola'},
  location:{it:'Localizzazione',en:'Location',es:'Ubicación',fr:'Localisation',de:'Standort',pt:'Localização'},
  survival:{it:'Manuale di sopravvivenza',en:'Survival manual',es:'Manual de supervivencia',fr:'Manuel de survie',de:'Überlebenshandbuch',pt:'Manual de sobrevivência'},
  dataSpace:{it:'Dati e spazio',en:'Data and storage',es:'Datos y espacio',fr:'Données et espace',de:'Daten und Speicher',pt:'Dados e espaço'},
  devices:{it:'Dispositivi collegati',en:'Linked devices',es:'Dispositivos vinculados',fr:'Appareils liés',de:'Verknüpfte Geräte',pt:'Dispositivos ligados'},
  accessibility:{it:'Accessibilità',en:'Accessibility',es:'Accesibilidad',fr:'Accessibilité',de:'Barrierefreiheit',pt:'Acessibilidade'},
  help:{it:'Assistenza',en:'Help',es:'Ayuda',fr:'Aide',de:'Hilfe',pt:'Ajuda'},
  invite:{it:'Invita un contatto',en:'Invite a contact',es:'Invitar a un contacto',fr:'Inviter un contact',de:'Kontakt einladen',pt:'Convidar um contacto'},
  subscriptions:{it:'Abbonamenti River',en:'River subscriptions',es:'Suscripciones River',fr:'Abonnements River',de:'River-Abos',pt:'Subscrições River'},
  accountSecurity:{it:'Account e sicurezza',en:'Account and security',es:'Cuenta y seguridad',fr:'Compte et sécurité',de:'Konto und Sicherheit',pt:'Conta e segurança'},
  appearance:{it:'Aspetto e avatar',en:'Appearance and avatar',es:'Aspecto y avatar',fr:'Apparence et avatar',de:'Aussehen und Avatar',pt:'Aspeto e avatar'},
  askRiver:{it:'Scrivi a River…',en:'Write to River…',es:'Escribe a River…',fr:'Écrivez à River…',de:'Schreib an River…',pt:'Escreve à River…'},
  riverAnswersIn:{it:'River risponde in italiano',en:'River answers in English',es:'River responde en español',fr:'River répond en français',de:'River antwortet auf Deutsch',pt:'A River responde em português'},
  comingSoon:{it:'in arrivo',en:'coming soon',es:'próximamente',fr:'bientôt',de:'bald',pt:'em breve'},
  automatic:{it:'Automatica (telefono)',en:'Automatic (phone)',es:'Automático (teléfono)',fr:'Automatique (téléphone)',de:'Automatisch (Telefon)',pt:'Automático (telemóvel)'},
  messages:{it:'Messaggi',en:'Messages',es:'Mensajes',fr:'Messages',de:'Nachrichten',pt:'Mensagens'},
  home:{it:'Home',en:'Home',es:'Inicio',fr:'Accueil',de:'Start',pt:'Início'},
  publish:{it:'Pubblica',en:'Publish',es:'Publicar',fr:'Publier',de:'Veröffentlichen',pt:'Publicar'},
  like:{it:'Mi piace',en:'Like',es:'Me gusta',fr:"J'aime",de:'Gefällt mir',pt:'Gosto'},
  comments:{it:'Commenti',en:'Comments',es:'Comentarios',fr:'Commentaires',de:'Kommentare',pt:'Comentários'},
  community:{it:'Community',en:'Community',es:'Comunidad',fr:'Communauté',de:'Community',pt:'Comunidade'},
  createContent:{it:'Crea un contenuto',en:'Create content',es:'Crear contenido',fr:'Créer un contenu',de:'Inhalt erstellen',pt:'Criar conteúdo'},
  feed:{it:'Il Fiume dei contenuti',en:'The content River',es:'El río de contenidos',fr:'Le fleuve de contenus',de:'Der Inhaltsfluss',pt:'O rio de conteúdos'},
  shop:{it:'Negozio',en:'Shop',es:'Tienda',fr:'Boutique',de:'Shop',pt:'Loja'},
  translateFrom:{it:'Da',en:'From',es:'De',fr:'De',de:'Von',pt:'De'},
  translateTo:{it:'A',en:'To',es:'A',fr:'Vers',de:'Nach',pt:'Para'},
  translating:{it:'Traduco…',en:'Translating…',es:'Traduciendo…',fr:'Traduction…',de:'Übersetze…',pt:'A traduzir…'},
  translationConsent:{it:'Tocca Traduci per inviare solo questo testo al traduttore River.',en:'Tap Translate to send only this text to the River translator.',es:'Toca Traducir para enviar solo este texto al traductor River.',fr:'Touchez Traduire pour envoyer uniquement ce texte au traducteur River.',de:'Tippe auf Übersetzen, um nur diesen Text an den River-Übersetzer zu senden.',pt:'Toca em Traduzir para enviar apenas este texto ao tradutor River.'},
  original:{it:'Originale',en:'Original',es:'Original',fr:'Original',de:'Original',pt:'Original'},
};
export function rsT(lang,key){const l=RS_ACTIVE_LANGUAGES.includes(lang)?lang:'en';return (T[key]&& (T[key][l]||T[key].en||T[key].it))||key;}
export function rsDetectLanguage(){
  try{const list=(navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||'en']);
    for(const item of list){const code=String(item||'').toLowerCase().split('-')[0];if(RS_LANGUAGES.some(([c])=>c===code))return code;}}catch{}
  return 'en';
}
export function rsIsManualLanguage(){try{return localStorage.getItem('riverspend-language-manual')==='1';}catch{return false;}}
export function rsInitialLanguage(){
  try{const saved=localStorage.getItem('riverspend-language');
    if(rsIsManualLanguage()&&saved&&RS_LANGUAGES.some(([c])=>c===saved))return saved;}catch{}
  return rsDetectLanguage();
}
export function rsSetLanguage(lang,manual=true){
  try{localStorage.setItem('riverspend-language',lang);localStorage.setItem('riverspend-language-manual',manual?'1':'0');}catch{}
  try{document.documentElement.lang=lang;}catch{}
  try{window.dispatchEvent(new CustomEvent('riverspend:language-change',{detail:{language:lang,manual}}));}catch{}
}
export function rsUseAutomaticLanguage(){const lang=rsDetectLanguage();rsSetLanguage(lang,false);return lang;}
export function rsLocale(lang){return {it:'it-IT',en:'en-GB',es:'es-ES',fr:'fr-FR',de:'de-DE',pt:'pt-PT'}[lang]||lang||'en-GB';}
export function rsFormatDate(lang,value,options){try{return new Intl.DateTimeFormat(rsLocale(lang),options||{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));}catch{return String(value||'');}}
export function rsFormatNumber(lang,value,options){try{return new Intl.NumberFormat(rsLocale(lang),options).format(Number(value)||0);}catch{return String(value??'');}}
export function rsFormatCurrency(lang,value,currency='EUR'){return rsFormatNumber(lang,value,{style:'currency',currency});}
