import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  Pressable,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';

const API_URL = 'https://river-spend-mauryle75-8055s-projects.vercel.app/api/products';
const SUPABASE_URL = 'https://rkwqmteuxpdgdhgowbpn.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
const supabase = SUPABASE_PUBLISHABLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;
const categories = ['🔥 In evidenza', '📱 Elettronica', '👟 Moda', '🏠 Casa', '🚲 Sport', '🎮 Gaming'];

type MediaAsset = ImagePicker.ImagePickerAsset;

export default function App() {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [showPublish, setShowPublish] = useState(false);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('1');
  const [description, setDescription] = useState('');
  const [condition, setCondition] = useState('Usato');
  const [category, setCategory] = useState('Elettronica');
  const [locality, setLocality] = useState('');
  const [province, setProvince] = useState('');
  const [publishMessage, setPublishMessage] = useState('');
  const [user, setUser] = useState<any>(null);\n  const [companies, setCompanies] = useState<any[]>([]);\n  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [showAuth, setShowAuth] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(API_URL)
      .then((response) => {
        if (!response.ok) throw new Error('Errore Market');
        return response.json();
      })
      .then((data) => { if (active) setProducts(Array.isArray(data) ? data : []); })
      .catch(() => { if (active) setError('Market temporaneamente non disponibile.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (activeSession) setUser(data.session?.user ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    let activeSession = true;
    return () => {
      activeSession = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!supabase || !user?.id) {
      setCompanies([]);
      setSelectedCompanyId('');
      return () => { active = false; };
    }
    supabase.from('rivercloud_company_memberships')
      .select('company_id, role, status, rivercloud_companies(id, display_name, status)')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setCompanies([]);
          setSelectedCompanyId('');
          return;
        }
        const available = (data || [])
          .filter((item: any) => item.rivercloud_companies?.status === 'active')
          .map((item: any) => ({ id: item.company_id, name: item.rivercloud_companies.display_name, role: item.role }));
        setCompanies(available);
        setSelectedCompanyId(current => available.some((item: any) => item.id === current) ? current : '');
      });
    return () => { active = false; };
  }, [user?.id]);

  const handleAuth = async () => {
    if (!supabase) {
      setAuthMessage('Configurazione Supabase non ancora inserita nell’app.');
      return;
    }
    if (!authEmail.trim() || !authPassword) {
      setAuthMessage('Inserisci email e password.');
      return;
    }
    setAuthLoading(true);
    setAuthMessage('');
    try {
      const result = authMode === 'login'
        ? await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword });
      if (result.error) throw result.error;
      if (authMode === 'signup' && !result.data.session) {
        setAuthMessage('Account creato. Controlla la tua email per confermare l’account.');
      } else {
        setAuthMessage('Accesso effettuato.');
        setShowAuth(false);
      }
    } catch (err: any) {
      setAuthMessage(err?.message || 'Impossibile completare l’accesso.');
    } finally {
      setAuthLoading(false);
    }
  };

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
  };

  const refreshProducts = async () => {
    try {
      const response = await fetch(API_URL);
      if (!response.ok) return;
      const data = await response.json();
      setProducts(Array.isArray(data) ? data : []);
    } catch {}
  };

  const publishProduct = async () => {
    if (!title.trim() || !price.trim()) {
      setPublishMessage('Inserisci almeno titolo e prezzo.');
      return;
    }
    if (!supabase) {
      setPublishMessage('Supabase non è ancora configurato nell’app.');
      return;
    }
    if (!user) {
      setPublishMessage('Devi accedere al tuo account RiverSpend prima di pubblicare.');
      setShowAuth(true);
      return;
    }

    const numericPrice = Number(String(price).replace(',', '.'));
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setPublishMessage('Inserisci un prezzo valido.');
      return;
    }

    const numericStock = Number(stock);
    if (!Number.isInteger(numericStock) || numericStock < 1) {
      setPublishMessage('Inserisci una quantità disponibile di almeno 1.');
      return;
    }

    setPublishMessage('Pubblicazione in corso…');
    try {
      const productId = Crypto.randomUUID();
      const uploaded = [];

      for (let index = 0; index < media.length; index += 1) {
        const asset = media[index];
        const response = await fetch(asset.uri);
        const body = await response.arrayBuffer();
        const isVideo = asset.type === 'video';
        const mimeType = asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg');
        const extension = (asset.fileName?.split('.').pop() || (isVideo ? 'mp4' : 'jpg')).toLowerCase();
        const path = `${user.id}/${productId}/${index + 1}.${extension}`;

        const upload = await supabase.storage.from('product-images').upload(path, body, {
          contentType: mimeType,
          upsert: false,
        });
        if (upload.error) throw upload.error;

        const publicUrl = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
        uploaded.push({ media_type: isVideo ? 'video' : 'image', media_url: publicUrl, sort_order: index, seller_id: user.id });
      }

      const product = {
        id: productId,
        name: title.trim(),
        price: numericPrice,
        stock: numericStock,
        condition,
        category,
        description: description.trim(),
        image: uploaded.find((item) => item.media_type === 'image')?.media_url || null,
        seller_id: user.id,
        seller_type: selectedCompanyId ? 'Professionista' : 'Privato',\n        company_id: selectedCompanyId || null,
        locality: locality.trim() || null,
        province: province.trim() || null,
        original_language: 'it',
        homepage_expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        status: 'published',
      };

      const productInsert = await supabase.from('products').insert(product);
      if (productInsert.error) throw productInsert.error;

      if (uploaded.length) {
        const mediaInsert = await supabase.from('product_media').insert(
          uploaded.map((item) => ({ product_id: productId, ...item }))
        );
        if (mediaInsert.error) {
          await supabase.from('products').delete().eq('id', productId);
          throw mediaInsert.error;
        }
      }

      setPublishMessage('✅ Prodotto pubblicato nel RiverSpend Market.');
      setTitle('');
      setPrice('');
      setStock('1');
      setDescription('');
      setCondition('Usato');
      setCategory('Elettronica');
      setLocality('');
      setProvince('');
      setMedia([]);
      await refreshProducts();
    } catch (err: any) {
      setPublishMessage(err?.message || 'Pubblicazione non riuscita.');
    }
  };

  const addCameraPhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Fotocamera', 'Per scattare una foto devi autorizzare la fotocamera.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsEditing: false,
    });

    if (!result.canceled && result.assets.length) {
      setMedia((current) => [...current, ...result.assets].slice(0, 20));
    }
  };

  const addLibraryMedia = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Foto e video', 'Per scegliere foto o video devi autorizzare l'accesso ai contenuti multimediali.');
      return;
    }

    const remaining = Math.max(1, 20 - media.length);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 1,
      allowsEditing: false,
    });

    if (!result.canceled && result.assets.length) {
      setMedia((current) => [...current, ...result.assets].slice(0, 20));
    }
  };

  const openMediaMenu = () => {
    Alert.alert('Aggiungi foto o video', 'Puoi usare direttamente la fotocamera oppure scegliere i contenuti dal telefono.', [
      { text: 'Annulla', style: 'cancel' },
      { text: '📷 Scatta foto', onPress: addCameraPhoto },
      { text: '🖼️ Foto / video', onPress: addLibraryMedia },
    ]);
  };

  const removeMedia = (uri: string) => {
    setMedia((current) => current.filter((item) => item.uri !== uri));
  };

  const visibleProducts = products.filter((product) => {
    if (!query.trim()) return true;
    const q = query.trim().toLocaleLowerCase('it');
    return [product.titolo, product.categoria, product.descrizione].some((value) =>
      String(value || '').toLocaleLowerCase('it').includes(q)
    );
  }).slice(0, 12);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View><Text style={styles.logo}>RiverSpend</Text><Text style={styles.shop}>Shop</Text></View>
          <Pressable style={styles.netButton}><Text style={styles.netIcon}>🕸️</Text><Text style={styles.netText}>La mia Rete</Text></Pressable>
        </View>
        <Text style={styles.tagline}>YOUR SHOP • YOUR FLOW</Text>
        <View style={styles.accountBar}>
          <Text style={styles.accountText}>{user ? `👤 ${user.email}` : '👤 Account RiverSpend non collegato'}</Text>
          <Pressable style={styles.accountButton} onPress={() => user ? signOut() : setShowAuth(true)}>
            <Text style={styles.accountButtonText}>{user ? 'Esci' : 'Accedi'}</Text>
          </Pressable>
          <Pressable style={[styles.accountButton, { marginLeft: 6 }]} onPress={() => Linking.openURL('https://www.riverspend.com/azienda')}>
            <Text style={styles.accountButtonText}>Azienda</Text>
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Cerca nel RiverSpendShop"
            placeholderTextColor="#789096"
            style={styles.search}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
          {categories.map((item) => (
            <Pressable key={item} style={styles.category}><Text style={styles.categoryText}>{item}</Text></Pressable>
          ))}
        </ScrollView>

        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>RIVERSPENDSHOP</Text>
          <Text style={styles.heroTitle}>Il tuo mercato.</Text>
          <Text style={styles.heroTitle}>Il tuo flusso.</Text>
          <Text style={styles.heroText}>Scopri prodotti, occasioni e nuovi arrivi nella tua Rete.</Text>
          <View style={styles.heroActions}>
            <Pressable style={styles.heroButton} onPress={() => setShowPublish(true)}>
              <Text style={styles.heroButtonText}>📦 Pubblica prodotto</Text>
            </Pressable>
            <Pressable style={styles.heroButtonSecondary} onPress={openMediaMenu}>
              <Text style={styles.heroButtonSecondaryText}>📷 Foto / video</Text>
            </Pressable>
          </View>
        </View>

        {showAuth && (
          <View style={styles.publishCard}>
            <View style={styles.mediaHead}>
              <View>
                <Text style={styles.mediaTitle}>{authMode === 'login' ? '🔐 Accedi a RiverSpend' : '🆕 Crea account RiverSpend'}</Text>
                <Text style={styles.mediaSub}>Serve un account per pubblicare prodotti.</Text>
              </View>
              <Pressable onPress={() => setShowAuth(false)}><Text style={styles.closeText}>×</Text></Pressable>
            </View>
            <TextInput value={authEmail} onChangeText={setAuthEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Email" placeholderTextColor="#789096" style={styles.field} />
            <TextInput value={authPassword} onChangeText={setAuthPassword} secureTextEntry placeholder="Password" placeholderTextColor="#789096" style={styles.field} />
            <Pressable style={styles.publishButton} onPress={handleAuth} disabled={authLoading}>
              <Text style={styles.publishButtonText}>{authLoading ? 'Attendi…' : authMode === 'login' ? '🔐 Accedi' : '🆕 Crea account'}</Text>
            </Pressable>
            <Pressable onPress={() => setAuthMode((mode) => mode === 'login' ? 'signup' : 'login')}>
              <Text style={styles.switchAuth}>{authMode === 'login' ? 'Non hai un account? Crealo' : 'Hai già un account? Accedi'}</Text>
            </Pressable>
            {!!authMessage && <Text style={styles.publishMessage}>{authMessage}</Text>}
          </View>
        )}

        {showPublish && (
          <View style={styles.publishCard}>
            <View style={styles.mediaHead}>
              <View>
                <Text style={styles.mediaTitle}>📦 Pubblica prodotto</Text>
                <Text style={styles.mediaSub}>Compila l'annuncio direttamente da RiverSpendShop.</Text>
              </View>
              <Pressable onPress={() => setShowPublish(false)}><Text style={styles.closeText}>×</Text></Pressable>
            </View>
            <TextInput value={title} onChangeText={setTitle} placeholder="Titolo prodotto" placeholderTextColor="#789096" style={styles.field} />
            <TextInput value={price} onChangeText={setPrice} placeholder="Prezzo €" placeholderTextColor="#789096" keyboardType="decimal-pad" style={styles.field} />
            <TextInput value={stock} onChangeText={setStock} placeholder="Quantità disponibile (min. 1)" placeholderTextColor="#789096" keyboardType="number-pad" style={styles.field} />
            {companies.length > 0 && (
              <View style={{ marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: '#eefaf8', borderWidth: 1, borderColor: '#b8e9eb' }}>
                <Text style={{ fontSize: 12, fontWeight: '900', color: '#0f766e' }}>🏢 Profilo venditore</Text>
                <Pressable onPress={() => setSelectedCompanyId('')} style={{ marginTop: 8, padding: 9, borderRadius: 10, backgroundColor: selectedCompanyId ? '#fff' : '#ccefeb' }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#12343a' }}>Privato</Text>
                </Pressable>
                {companies.map((item) => (
                  <Pressable key={item.id} onPress={() => setSelectedCompanyId(item.id)} style={{ marginTop: 6, padding: 9, borderRadius: 10, backgroundColor: selectedCompanyId === item.id ? '#ccefeb' : '#fff' }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#12343a' }}>Azienda · {item.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <TextInput value={description} onChangeText={setDescription} placeholder="Descrizione" placeholderTextColor="#789096" multiline style={[styles.field, styles.textArea]} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.choiceRow}>
              {['Nuovo','Usato','Come nuovo'].map((item) => (
                <Pressable key={item} onPress={() => setCondition(item)} style={[styles.choice, condition === item && styles.choiceActive]}>
                  <Text style={[styles.choiceText, condition === item && styles.choiceTextActive]}>{item}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.choiceRow}>
              {['Elettronica','Moda','Casa','Sport','Gaming','Altro'].map((item) => (
                <Pressable key={item} onPress={() => setCategory(item)} style={[styles.choice, category === item && styles.choiceActive]}>
                  <Text style={[styles.choiceText, category === item && styles.choiceTextActive]}>{item}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.twoFields}>
              <TextInput value={locality} onChangeText={setLocality} placeholder="Località" placeholderTextColor="#789096" style={[styles.field, styles.halfField]} />
              <TextInput value={province} onChangeText={setProvince} placeholder="Provincia" placeholderTextColor="#789096" style={[styles.field, styles.halfField]} />
            </View>
            <Pressable style={styles.mediaAddLarge} onPress={openMediaMenu}>
              <Text style={styles.mediaAddText}>📷 Aggiungi fino a 20 foto/video</Text>
            </Pressable>
            {media.length > 0 && <Text style={styles.mediaSub}>{media.length}/20 media pronti per l'annuncio.</Text>}
            <Pressable style={styles.publishButton} onPress={publishProduct}>
              <Text style={styles.publishButtonText}>🕸️ Pubblica nel Market</Text>
            </Pressable>
            {!!publishMessage && <Text style={styles.publishMessage}>{publishMessage}</Text>}
          </View>
        )}

        {media.length > 0 && (
          <View style={styles.mediaCard}>
            <View style={styles.mediaHead}>
              <View>
                <Text style={styles.mediaTitle}>I tuoi media</Text>
                <Text style={styles.mediaSub}>{media.length}/20 elementi selezionati</Text>
              </View>
              {media.length < 20 && (
                <Pressable onPress={openMediaMenu} style={styles.mediaAdd}>
                  <Text style={styles.mediaAddText}>＋ Aggiungi</Text>
                </Pressable>
              )}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaRow}>
              {media.map((item, index) => (
                <View key={item.uri + index} style={styles.mediaItem}>
                  {item.type === 'video' ? (
                    <View style={styles.videoThumb}><Text style={styles.videoIcon}>▶</Text><Text style={styles.videoLabel}>VIDEO</Text></View>
                  ) : (
                    <Image source={{ uri: item.uri }} style={styles.mediaImage} resizeMode="cover" />
                  )}
                  <Pressable onPress={() => removeMedia(item.uri)} style={styles.removeMedia}>
                    <Text style={styles.removeMediaText}>×</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
            <Text style={styles.mediaNote}>Questa prima versione prepara la funzione nativa Android/iPhone. Il caricamento definitivo nel Market verrà collegato al backend nel prossimo blocco.</Text>
          </View>
        )}

        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>✨ Prodotti del Market</Text>
          <Text style={styles.sectionLink}>{products.length} disponibili</Text>
        </View>

        {loading && (
          <View style={styles.stateCard}>
            <ActivityIndicator size="small" color="#0f766e" />
            <Text style={styles.stateText}>Caricamento prodotti reali…</Text>
          </View>
        )}
        {!loading && error !== '' && (
          <View style={styles.stateCard}>
            <Text style={styles.emptyIcon}>🌊</Text>
            <Text style={styles.emptyTitle}>Market non raggiungibile</Text>
            <Text style={styles.stateText}>{error}</Text>
          </View>
        )}
        {!loading && !error && visibleProducts.length === 0 && (
          <View style={styles.stateCard}>
            <Text style={styles.emptyIcon}>🌊</Text>
            <Text style={styles.emptyTitle}>Nessun prodotto trovato</Text>
            <Text style={styles.stateText}>Prova una ricerca diversa.</Text>
          </View>
        )}

        <View style={styles.grid}>
          {visibleProducts.map((product) => {
            const image = Array.isArray(product.immagini) ? product.immagini[0] : '';
            return (
              <Pressable key={product.id} style={styles.productCard}>
                {image ? <Image source={{ uri: image }} style={styles.productImage} resizeMode="contain" /> : <View style={styles.noImage}><Text style={styles.noImageText}>🌊</Text></View>}
                <Text numberOfLines={2} style={styles.productTitle}>{product.titolo || 'Prodotto'}</Text>
                <Text style={styles.productPrice}>€ {Number(product.prezzo || 0).toFixed(2)}</Text>
                <Text numberOfLines={1} style={styles.productMeta}>{product.venditoreTipo || 'Privato'} · {product.categoria || 'Market'}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.appsRow}>
          <View style={styles.miniCard}><Text style={styles.miniIcon}>🔮</Text><Text style={styles.miniTitle}>RS FORCE</Text></View>
          <View style={styles.miniCard}><Text style={styles.miniIcon}>🎡</Text><Text style={styles.miniTitle}>RS FORTUNE</Text></View>
          <View style={styles.miniCard}><Text style={styles.miniIcon}>🎟️</Text><Text style={styles.miniTitle}>RS LOTTERY</Text></View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#f7fbfb'},container:{padding:18,paddingBottom:40},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8},
  logo:{fontSize:30,fontWeight:'900',color:'#111827'},shop:{marginTop:-5,fontSize:25,fontStyle:'italic',fontWeight:'900',color:'#b08a3c',marginLeft:7},tagline:{marginTop:3,fontSize:9,letterSpacing:1.7,color:'#64748b'},
  netButton:{alignItems:'center',paddingVertical:8,paddingHorizontal:10,borderRadius:14,backgroundColor:'#e5f8f7'},netIcon:{fontSize:20},netText:{marginTop:2,fontSize:9,fontWeight:'800',color:'#0f766e'},
  searchBox:{marginTop:18,flexDirection:'row',alignItems:'center',backgroundColor:'#fff',borderWidth:1,borderColor:'#dbe4e7',borderRadius:16,paddingHorizontal:13},searchIcon:{fontSize:25,color:'#0f766e'},search:{flex:1,paddingVertical:13,paddingHorizontal:8,fontSize:14,color:'#111827'},
  categories:{paddingVertical:14,gap:8},category:{backgroundColor:'#fff',borderWidth:1,borderColor:'#dbe4e7',borderRadius:18,paddingHorizontal:12,paddingVertical:9},categoryText:{fontSize:11,fontWeight:'700',color:'#334155'},
  hero:{marginTop:5,borderRadius:24,padding:22,backgroundColor:'#dffcff',borderWidth:1,borderColor:'#b8e9eb'},heroEyebrow:{fontSize:10,fontWeight:'900',letterSpacing:2,color:'#0f766e'},heroTitle:{marginTop:2,fontSize:30,lineHeight:32,fontWeight:'900',color:'#10252a'},heroText:{marginTop:10,maxWidth:300,fontSize:14,lineHeight:20,color:'#31555b'},heroButton:{alignSelf:'flex-start',marginTop:17,paddingHorizontal:16,paddingVertical:11,borderRadius:14,backgroundColor:'#0f766e'},heroButtonText:{color:'#fff',fontSize:12,fontWeight:'900'},
  accountBar:{marginTop:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:10,borderRadius:14,backgroundColor:'#fff',borderWidth:1,borderColor:'#dbe4e7'},accountText:{fontSize:10,color:'#475569',flex:1},accountButton:{paddingHorizontal:12,paddingVertical:7,borderRadius:10,backgroundColor:'#e5f8f7'},accountButtonText:{fontSize:10,fontWeight:'900',color:'#0f766e'},switchAuth:{marginTop:10,textAlign:'center',fontSize:11,fontWeight:'800',color:'#0f766e'},
  mediaCard:{marginTop:14,padding:15,borderRadius:20,backgroundColor:'#fff',borderWidth:1,borderColor:'#b8e9eb'},mediaHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},mediaTitle:{fontSize:17,fontWeight:'900',color:'#111827'},mediaSub:{marginTop:3,fontSize:11,color:'#64748b'},mediaAdd:{paddingHorizontal:11,paddingVertical:8,borderRadius:12,backgroundColor:'#e5f8f7'},mediaAddText:{fontSize:11,fontWeight:'900',color:'#0f766e'},mediaRow:{paddingTop:12,gap:8},mediaItem:{position:'relative',width:82,height:82},mediaImage:{width:82,height:82,borderRadius:12},videoThumb:{width:82,height:82,borderRadius:12,backgroundColor:'#10252a',alignItems:'center',justifyContent:'center'},videoIcon:{fontSize:24,color:'#fff'},videoLabel:{marginTop:3,fontSize:8,fontWeight:'900',color:'#fff'},removeMedia:{position:'absolute',right:-5,top:-5,width:23,height:23,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'#111827'},removeMediaText:{color:'#fff',fontSize:18,lineHeight:20},mediaNote:{marginTop:11,fontSize:10,lineHeight:15,color:'#64748b'},
  sectionHead:{marginTop:25,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},sectionTitle:{fontSize:19,fontWeight:'900',color:'#111827'},sectionLink:{fontSize:11,fontWeight:'800',color:'#0f766e'},
  stateCard:{marginTop:12,alignItems:'center',padding:25,borderRadius:20,backgroundColor:'#fff',borderWidth:1,borderColor:'#dbe4e7'},emptyIcon:{fontSize:30},emptyTitle:{marginTop:7,fontSize:17,fontWeight:'800',color:'#111827'},stateText:{marginTop:7,textAlign:'center',fontSize:13,lineHeight:19,color:'#64748b'},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',marginTop:12},productCard:{width:'48.5%',marginBottom:12,padding:10,borderRadius:18,backgroundColor:'#fff',borderWidth:1,borderColor:'#dbe4e7'},productImage:{width:'100%',height:145,backgroundColor:'#fff',borderRadius:12},noImage:{height:145,alignItems:'center',justifyContent:'center',backgroundColor:'#eef9fa',borderRadius:12},noImageText:{fontSize:30},productTitle:{marginTop:8,fontSize:13,fontWeight:'800',color:'#111827'},productPrice:{marginTop:5,fontSize:16,fontWeight:'900',color:'#0f766e'},productMeta:{marginTop:4,fontSize:10,color:'#64748b'},
  appsRow:{flexDirection:'row',gap:8,marginTop:8},miniCard:{flex:1,alignItems:'center',paddingVertical:13,borderRadius:16,backgroundColor:'#fff',borderWidth:1,borderColor:'#dbe4e7'},miniIcon:{fontSize:20},miniTitle:{marginTop:5,fontSize:8,fontWeight:'900',color:'#334155'}
});
