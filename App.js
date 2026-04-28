// 1. IMPORTACIONES (Ordenadas por origen: React, Librerías, Componentes locales)
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';

import DateTimePicker from '@react-native-community/datetimepicker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';

import { supabase } from './supabaseClient';

import { Ionicons } from '@expo/vector-icons'; // Iconos estándar de Expo
import { Keyboard, KeyboardAvoidingView, Platform, TouchableWithoutFeedback } from 'react-native';
import * as Updates from 'expo-updates'; // 1. Importar la librería

// =========================================================
// 2. COMPONENTE PRINCIPAL (App)
// =========================================================
export default function App() {
    useEffect(() => {
    async function onFetchUpdateAsync() {
      if (__DEV__) return; // Evita que busque actualizaciones mientras programas
      
      try {
        const update = await Updates.checkForUpdateAsync();

        if (update.isAvailable) {
          await Updates.fetchUpdateAsync();
          Alert.alert(
            "Actualización disponible",
            "Se han aplicado mejoras. La app se reiniciará para mostrar los cambios.",
            [{ text: "Aceptar", onPress: async () => await Updates.reloadAsync() }]
          );
        }
      } catch (error) {
        console.log(`Error al buscar actualizaciones: ${error}`);
      }
    }

    onFetchUpdateAsync();
  }, []);
    const [session, setSession] = useState(null); // Ahora guardaremos el objeto del usuario aquí
    const [userRole, setUserRole] = useState(null);
    const [view, setView] = useState('login');
    const [trabajadorAEditar, setTrabajadorAEditar] = useState(null);
    const [trabajadorParaCarnet, setTrabajadorParaCarnet] = useState(null);

    if (!session) {
        return (
            <LoginScreen
                onLogin={(userData, role) => {
                    setSession(userData); // Guardamos los datos del usuario de la tabla
                    setUserRole(role);
                    setView('menu');
                }}
            />
        );
    }

    return (
        <View style={styles.container}>
            {/* CABECERA */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerTitle}>SISTEMA DE ASISTENCIA</Text>
                    <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>
                        MODO {userRole?.toUpperCase()}
                    </Text>
                </View>
                <TouchableOpacity
                    onPress={() => { supabase.auth.signOut(); setSession(null); }}
                    style={{ backgroundColor: '#ffeded', padding: 8, borderRadius: 10 }}
                >
                    <Text style={{ color: '#d63031', fontWeight: 'bold', fontSize: 12 }}>SALIR</Text>
                </TouchableOpacity>
            </View>

            {/* VISTA DINÁMICA */}
            <View style={{ flex: 1 }}>
                {view === 'menu' && <Menu userRole={userRole} setView={setView} />}
                {view === 'scanner' && <ScannerComponent onBack={() => setView('menu')} session={session} />}
                {view === 'reportes' && <ReportesScreen onBack={() => setView('menu')} />}
                {view === 'gestion' && (
                    <GestionPersonal
                        onBack={() => setView('menu')}
                        setView={setView}
                        setTrabajadorAEditar={setTrabajadorAEditar}
                    />
                )}
                {view === 'registro' && (
                    <RegistroPersonal
                        session={session} // <--- PASAR ESTO
                        edicion={trabajadorAEditar}
                        onSuccess={(t) => {
                            setTrabajadorParaCarnet(t);
                            setView('menu'); // O la vista que desees
                        }}
                        onBack={() => {
                            setView(trabajadorAEditar ? 'gestion' : 'menu');
                            setTrabajadorAEditar(null);
                        }}
                    />
                )}
                {/* NUEVA VISTA PARA CREAR USUARIOS DE LA APP */}
                {view === 'usuarios' && <CrearUsuariosScreen onBack={() => setView('menu')} />}
            </View>

            {/* MODAL PARA EL CARNET DIGITAL */}
            <Modal visible={!!trabajadorParaCarnet} animationType="slide" transparent={true}>
                <CarnetModal
                    trabajador={trabajadorParaCarnet}
                    onClose={() => setTrabajadorParaCarnet(null)}
                />
            </Modal>
        </View>
    );
}

// =========================================================
// 3. COMPONENTES DE PANTALLAS
// =========================================================

// --- PANTALLA: CARNET MODAL ---
const CarnetModal = ({ trabajador, onClose }) => {
    const viewShotRef = useRef();

    const descargarCarnet = async () => {
        try {
            const uri = await viewShotRef.current.capture();
            await Sharing.shareAsync(uri, {
                mimeType: 'image/png',
                dialogTitle: `Carnet de ${trabajador.nombre_completo}`,
            });
        } catch (error) {
            Alert.alert("Error", "No se pudo generar la imagen del carnet.");
        }
    };

    return (
        <View style={carnetStyles.modalOverlay}>
            <View style={carnetStyles.modalContent}>
                
                {/* ÁREA DE CAPTURA */}
                <ViewShot ref={viewShotRef} options={{ format: "png", quality: 1.0 }}>
                    <View style={carnetStyles.carnetCard}>
                        {/* Cabecera con Estilo */}
                        <View style={[carnetStyles.headerStrip, { backgroundColor: trabajador.nivel === 'primaria' ? '#2e7d32' : '#1565c0' }]} />
                        
                        <View style={carnetStyles.cardBody}>
                            <Text style={carnetStyles.orgTitle}>SISTEMA DE ASISTENCIA</Text>
                            <Text style={carnetStyles.orgSub}>CAFETERÍA</Text>

                            {/* Foto con borde circular estilizado */}
                            <View style={[carnetStyles.fotoContainer, { borderColor: trabajador.nivel === 'primaria' ? '#2e7d32' : '#1565c0' }]}>
                                <Image source={{ uri: trabajador.foto_url }} style={carnetStyles.foto} />
                            </View>

                            <Text style={carnetStyles.nombre}>{trabajador.nombre_completo.toUpperCase()}</Text>
                            
                            <View style={carnetStyles.infoRow}>
                                <Text style={carnetStyles.dniLabel}>DNI:</Text>
                                <Text style={carnetStyles.dniValue}>{trabajador.dni}</Text>
                            </View>

                            <View style={[carnetStyles.nivelBadge, { backgroundColor: trabajador.nivel === 'primaria' ? '#e8f5e9' : '#e3f2fd' }]}>
                                <Text style={[carnetStyles.nivelText, { color: trabajador.nivel === 'primaria' ? '#2e7d32' : '#1565c0' }]}>
                                    {trabajador.nivel.toUpperCase()}
                                </Text>
                            </View>

                            {/* Área del QR */}
                            <View style={carnetStyles.qrSection}>
                                <View style={carnetStyles.qrBackground}>
                                    <QRCode value={trabajador.id} size={130} color="black" backgroundColor="white" />
                                </View>
                                <Text style={carnetStyles.scanMe}>ESCANEAME PARA ASISTENCIA</Text>
                            </View>
                        </View>
                        
                        {/* Pie del carnet */}
                        <View style={carnetStyles.footerStrip} />
                    </View>
                </ViewShot>

                {/* BOTONES DE ACCIÓN (Fuera del ViewShot) */}
                <View style={carnetStyles.actionButtons}>
                    <TouchableOpacity style={carnetStyles.btnShare} onPress={descargarCarnet}>
                        <Ionicons name="share-social" size={20} color="white" />
                        <Text style={carnetStyles.btnText}>COMPARTIR CARNET</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={carnetStyles.btnClose} onPress={onClose}>
                        <Text style={carnetStyles.btnCloseText}>CERRAR</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
};

// --- PANTALLA: LOGIN ---
const LoginScreen = ({ onLogin }) => {
    const [user, setUser] = useState('');
    const [pass, setPass] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async () => {
        if (!user || !pass) return Alert.alert("Error", "Ingresa usuario y contraseña");
        setLoading(true);

        const cleanUser = user.trim().toLowerCase();
        const cleanPass = pass.trim();

        try {
            // 1. Buscamos primero si el usuario existe para obtener su sal (salt) y verificar
            // Utilizamos un filtro de SQL para que Supabase compare el hash
            const { data, error } = await supabase
                .from('usuarios_app')
                .select('*')
                .eq('usuario', cleanUser)
                .single();

            if (error || !data) {
                setLoading(false);
                return Alert.alert("Error", "Usuario no encontrado");
            }

            // 2. Usamos una pequeña "trampa" legal de SQL para validar:
            // Consultamos si existe el usuario cuya contraseña coincida con el hash
            const { data: isValid, error: authError } = await supabase
                .rpc('verificar_password', {
                    p_usuario: cleanUser,
                    p_pass: cleanPass
                });

            if (authError || !isValid) {
                Alert.alert("Error", "Contraseña incorrecta");
            } else {
                console.log("Login seguro exitoso. Rol:", data.rol);
                onLogin(data, data.rol);
            }
        } catch (err) {
            Alert.alert("Error", "Error de conexión");
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={{ flex: 1 }}
        >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.loginContainer}>
                    {/* Icono Principal / Logo */}
                    <View style={styles.loginLogoContainer}>
                        <Ionicons name="cafe" size={80} color="#2e7d32" />
                    </View>

                    <Text style={styles.loginTitle}>Panel Cafetería</Text>
                    <Text style={styles.loginSubTitle}>Control de Asistencia</Text>

                    {/* Input de Usuario */}
                    <View style={styles.inputWrapper}>
                        <Ionicons name="person-outline" size={20} color="#666" style={styles.inputIcon} />
                        <TextInput
                            placeholder="Usuario"
                            style={styles.loginInput}
                            onChangeText={setUser}
                            autoCapitalize="none"
                            placeholderTextColor="#888"
                        />
                    </View>

                    {/* Input de Contraseña */}
                    <View style={styles.inputWrapper}>
                        <Ionicons name="lock-closed-outline" size={20} color="#666" style={styles.inputIcon} />
                        <TextInput
                            placeholder="Contraseña"
                            style={styles.loginInput}
                            secureTextEntry
                            onChangeText={setPass}
                            placeholderTextColor="#888"
                        />
                    </View>

                    <TouchableOpacity
                        style={styles.loginButton}
                        onPress={handleLogin}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <Text style={styles.loginButtonText}>INICIAR SESIÓN</Text>
                        )}
                    </TouchableOpacity>

                    <Text style={styles.loginFooter}>v1.2.0 - 2026</Text>
                </View>
            </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
    );
};

// --- PANTALLA: MENÚ PRINCIPAL ---
const Menu = ({ userRole, setView }) => (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 10 }}>
        {/* Banner Informativo (Opcional, da un toque pro) */}
        <View style={{ marginBottom: 25, padding: 15, backgroundColor: '#e8f5e9', borderRadius: 20, borderWidth: 1, borderColor: '#c8e6c9' }}>
            <Text style={{ color: '#2e7d32', fontWeight: 'bold', fontSize: 16 }}>¡Hola de nuevo!</Text>
            <Text style={{ color: '#666', fontSize: 13 }}>Selecciona una opción para comenzar.</Text>
        </View>

        {/* BOTÓN PRINCIPAL: ESCÁNER (Más grande) */}
        <TouchableOpacity style={styles.cardMain} onPress={() => setView('scanner')}>
            <View style={styles.iconCircle}>
                <Ionicons name="qr-code" size={30} color="#2e7d32" />
            </View>
            <View style={{ flex: 1, marginLeft: 15 }}>
                <Text style={styles.cardTitle}>Escáner de Asistencia</Text>
                <Text style={styles.cardSub}>Registrar entrada o salida</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>

        {userRole === 'admin' && (
            <View style={{ marginTop: 10, gap: 12 }}>
                <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#888', marginLeft: 5, marginBottom: 5 }}>ADMINISTRACIÓN</Text>

                <MenuButton
                    title="Registrar Nuevo Personal"
                    sub="Agregar trabajadores al sistema"
                    icon="person-add-outline"
                    color="#43a047"
                    onPress={() => setView('registro')}
                />
                <MenuButton
                    title="Gestión de Personal"
                    sub="Editar, activar o eliminar"
                    icon="people-outline"
                    color="#2e7d32"
                    onPress={() => setView('gestion')}
                />
                <MenuButton
                    title="Reportes y Exportación"
                    sub="Descargar asistencias en Excel"
                    icon="document-text-outline"
                    color="#1565c0"
                    onPress={() => setView('reportes')}
                />
                <MenuButton
                    title="Configurar Accesos"
                    sub="Crear usuarios porteros/admin"
                    icon="shield-checkmark-outline"
                    color="#6200ee"
                    onPress={() => setView('usuarios')}
                />
            </View>
        )}
    </ScrollView>
);

// Sub-componente para no repetir código
const MenuButton = ({ title, sub, icon, color, onPress }) => (
    <TouchableOpacity style={styles.card} onPress={onPress}>
        <View style={[styles.iconSmall, { backgroundColor: color + '15' }]}>
            <Ionicons name={icon} size={22} color={color} />
        </View>
        <View style={{ flex: 1, marginLeft: 15 }}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Text style={styles.cardSub}>{sub}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#ddd" />
    </TouchableOpacity>
);

// --- PANTALLA: REGISTRO DE PERSONAL ---
const RegistroPersonal = ({ onBack, onSuccess, edicion = null, session }) => {
    const [nombre, setNombre] = useState(edicion ? (edicion.nombre_completo || edicion.nombre) : '');
    const [dni, setDni] = useState(edicion ? edicion.dni : '');
    const [nivel, setNivel] = useState(edicion ? edicion.nivel : 'primaria');
    const [imagen, setImagen] = useState(edicion ? { uri: edicion.foto_url } : null);
    const [loading, setLoading] = useState(false);
    const [nuevaFoto, setNuevaFoto] = useState(false);

    const seleccionarImagen = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5
        });
        if (!result.canceled) {
            setImagen(result.assets[0]);
            setNuevaFoto(true);
        }
    };

    const guardar = async () => {
        if (!nombre || !dni || !imagen) return Alert.alert("Atención", "Por favor, completa todos los campos y la fotografía.");
        setLoading(true);

        try {
            let publicUrl = imagen.uri;
            if (nuevaFoto && imagen.uri) {
                const fileName = `${Date.now()}-${dni}.jpg`;
                const formData = new FormData();
                formData.append('file', {
                    uri: Platform.OS === 'ios' ? imagen.uri.replace('file://', '') : imagen.uri,
                    name: fileName,
                    type: 'image/jpeg',
                });

                const { error: uploadError } = await supabase.storage
                    .from('fotos_personal')
                    .upload(fileName, formData, { contentType: 'image/jpeg', upsert: true });

                if (uploadError) throw uploadError;

                const { data: urlData } = supabase.storage
                    .from('fotos_personal')
                    .getPublicUrl(fileName);

                publicUrl = urlData.publicUrl;
            }

            const payload = {
                nombre_completo: nombre,
                dni: dni,
                nivel: nivel,
                foto_url: publicUrl,
                creado_por: session?.usuario || 'admin_manual'
            };

            let res;
            if (edicion) {
                res = await supabase.from('trabajadores').update(payload).eq('id', edicion.id).select().single();
            } else {
                res = await supabase.from('trabajadores').insert([payload]).select().single();
            }

            if (res.error) throw res.error;
            Alert.alert("Éxito", "Personal registrado correctamente.");
            onSuccess(res.data);
        } catch (error) {
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <ScrollView style={{ backgroundColor: '#F8F9FA' }} contentContainerStyle={{ padding: 25, paddingBottom: 50 }}>
            {/* TÍTULO Y CABECERA DEL FORM */}
            <View style={{ marginBottom: 25 }}>
                <Text style={{ fontSize: 24, fontWeight: '900', color: '#1a1a1a' }}>
                    {edicion ? 'Editar Perfil' : 'Registro de Personal'}
                </Text>
                <Text style={{ color: '#666', fontSize: 14 }}>Ingresa los datos oficiales del trabajador.</Text>
            </View>

            {/* SECCIÓN DE FOTO */}
            <View style={{ alignItems: 'center', marginBottom: 30 }}>
                <TouchableOpacity onPress={seleccionarImagen} style={regStyles.photoContainer}>
                    {imagen ? (
                        <Image source={{ uri: imagen.uri }} style={regStyles.photoImage} />
                    ) : (
                        <View style={{ alignItems: 'center' }}>
                            <Ionicons name="camera" size={40} color="#2e7d32" />
                            <Text style={{ color: '#2e7d32', fontSize: 12, fontWeight: 'bold', marginTop: 5 }}>SUBIR FOTO</Text>
                        </View>
                    )}
                    <View style={regStyles.editBadge}>
                        <Ionicons name="pencil" size={14} color="white" />
                    </View>
                </TouchableOpacity>
            </View>

            {/* INPUTS ESTILIZADOS */}
            <View style={{ gap: 15 }}>
                <View>
                    <Text style={regStyles.label}>Nombre Completo</Text>
                    <TextInput
                        value={nombre}
                        placeholder="Ej. Juan Pérez"
                        style={regStyles.input}
                        onChangeText={setNombre}
                    />
                </View>

                <View>
                    <Text style={regStyles.label}>DNI / Identificación</Text>
                    <TextInput
                        value={dni}
                        placeholder="Número de documento"
                        style={regStyles.input}
                        keyboardType="numeric"
                        onChangeText={setDni}
                    />
                </View>

                <View>
                    <Text style={regStyles.label}>Nivel Académico</Text>
                    <View style={regStyles.nivelContainer}>
                        <TouchableOpacity
                            style={[regStyles.nivelBtn, nivel === 'primaria' && regStyles.nivelBtnActive]}
                            onPress={() => setNivel('primaria')}
                        >
                            <Ionicons name="school" size={18} color={nivel === 'primaria' ? 'white' : '#666'} />
                            <Text style={[regStyles.nivelText, nivel === 'primaria' && { color: 'white' }]}>Primaria</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[regStyles.nivelBtn, nivel === 'secundaria' && regStyles.nivelBtnActive]}
                            onPress={() => setNivel('secundaria')}
                        >
                            <Ionicons name="library" size={18} color={nivel === 'secundaria' ? 'white' : '#666'} />
                            <Text style={[regStyles.nivelText, nivel === 'secundaria' && { color: 'white' }]}>Secundaria</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* BOTONES DE ACCIÓN */}
            <View style={{ marginTop: 40, gap: 12 }}>
                <TouchableOpacity style={regStyles.btnGuardar} onPress={guardar} disabled={loading}>
                    {loading ? <ActivityIndicator color="white" /> : (
                        <>
                            <Ionicons name="checkmark-circle" size={20} color="white" />
                            <Text style={regStyles.btnTextMain}>GUARDAR REGISTRO</Text>
                        </>
                    )}
                </TouchableOpacity>

                <TouchableOpacity style={regStyles.btnCancelar} onPress={onBack}>
                    <Text style={{ color: '#666', fontWeight: 'bold' }}>CANCELAR</Text>
                </TouchableOpacity>
            </View>
        </ScrollView>
    );
};

// --- PANTALLA: ESCÁNER ---
const ScannerComponent = ({ onBack, session }) => {
    const [permission, requestPermission] = useCameraPermissions();
    const [scanned, setScanned] = useState(false);
    const [trabajador, setTrabajador] = useState(null);
    const [torch, setTorch] = useState(false); // Control de linterna

    if (!permission?.granted) return (
        <View style={styles.center}>
            <Ionicons name="camera-outline" size={80} color="#ccc" />
            <Text style={{ textAlign: 'center', marginVertical: 20, color: '#666' }}>
                Necesitamos permiso para usar la cámara y escanear los QR.
            </Text>
            <TouchableOpacity style={styles.loginButton} onPress={requestPermission}>
                <Text style={styles.loginButtonText}>Permitir Cámara</Text>
            </TouchableOpacity>
        </View>
    );

    const handleScan = async ({ data }) => {
        if (scanned || !data) return;
        setScanned(true);
        try {
            const { data: t, error } = await supabase.from('trabajadores').select('*').eq('id', data).single();
            if (t && t.activo) {
                setTrabajador(t);
            } else {
                Alert.alert("Acceso Denegado", t ? "El personal se encuentra INACTIVO." : "Código QR no reconocido.");
                setScanned(false);
            }
        } catch (e) {
            setScanned(false);
        }
    };

    const registrar = async (tipo) => {
        if (!trabajador?.id) return;
        try {
            const ahora = new Date();
            const inicioDia = new Date();
            inicioDia.setHours(0, 0, 0, 0);
            const finDia = new Date();
            finDia.setHours(23, 59, 59, 999);

            const { data: registrosHoy } = await supabase
                .from('asistencia')
                .select('tipo')
                .eq('trabajador_id', trabajador.id)
                .gte('fecha_hora', inicioDia.toISOString())
                .lte('fecha_hora', finDia.toISOString());

            const yaEntro = registrosHoy?.some(r => r.tipo === 'entrada');
            const yaSalio = registrosHoy?.some(r => r.tipo === 'salida');

            if (tipo === 'entrada' && yaEntro) return Alert.alert("Aviso", "Ya registró su ENTRADA hoy.");
            if (tipo === 'salida') {
                if (!yaEntro) return Alert.alert("Error", "Debe marcar ENTRADA primero.");
                if (yaSalio) return Alert.alert("Aviso", "Ya registró su SALIDA hoy.");
            }

            const { error: errorInsert } = await supabase.from('asistencia').insert([{
                trabajador_id: trabajador.id,
                tipo: tipo,
                fecha_hora: ahora.toISOString(),
                registrado_por: session?.usuario || 'Admin'
            }]);

            if (errorInsert) throw errorInsert;

            Alert.alert("¡Hecho!", `${tipo.toUpperCase()} registrada con éxito.`);
            setTrabajador(null);
            setScanned(false);
        } catch (e) {
            Alert.alert("Error", "No se pudo conectar con el servidor.");
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#000' }}>
            {!trabajador ? (
                <View style={{ flex: 1 }}>
                    <CameraView
                        style={StyleSheet.absoluteFillObject}
                        onBarcodeScanned={scanned ? undefined : handleScan}
                        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                        enableTorch={torch}
                    />

                    {/* OVERLAY DE ESCANEO PROFESIONAL */}
                    <View style={scanStyles.overlay}>
                        <View style={scanStyles.unfocusedContainer}></View>
                        <View style={scanStyles.middleContainer}>
                            <View style={scanStyles.unfocusedContainer}></View>
                            <View style={scanStyles.focusedContainer}>
                                {/* ESQUINAS DEL VISOR */}
                                <View style={[scanStyles.corner, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5 }]} />
                                <View style={[scanStyles.corner, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5 }]} />
                                <View style={[scanStyles.corner, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5 }]} />
                                <View style={[scanStyles.corner, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5 }]} />
                            </View>
                            <View style={scanStyles.unfocusedContainer}></View>
                        </View>
                        <View style={scanStyles.bottomContainer}>
                            <Text style={scanStyles.instructionText}>Enfoque el código QR dentro del recuadro</Text>
                        </View>
                    </View>

                    {/* BOTONES FLOTANTES */}
                    <TouchableOpacity style={scanStyles.btnFlash} onPress={() => setTorch(!torch)}>
                        <Ionicons name={torch ? "flashlight" : "flashlight-outline"} size={28} color="white" />
                    </TouchableOpacity>

                    <TouchableOpacity style={scanStyles.btnClose} onPress={onBack}>
                        <Ionicons name="close" size={30} color="white" />
                    </TouchableOpacity>
                </View>
            ) : (
                <View style={scanStyles.resultContainer}>
                    <View style={scanStyles.profileCard}>
                        <View style={scanStyles.imageWrapper}>
                            <Image source={{ uri: trabajador.foto_url }} style={scanStyles.fullFoto} />
                        </View>
                        <Text style={scanStyles.resNombre}>{trabajador.nombre_completo}</Text>
                        <View style={scanStyles.resBadge}>
                            <Text style={scanStyles.resBadgeText}>{trabajador.nivel?.toUpperCase()}</Text>
                        </View>

                        <View style={scanStyles.btnRow}>
                            <TouchableOpacity
                                style={[scanStyles.btnReg, { backgroundColor: '#2e7d32' }]}
                                onPress={() => registrar('entrada')}
                            >
                                <Ionicons name="log-in-outline" size={24} color="white" />
                                <Text style={scanStyles.btnRegText}>ENTRADA</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[scanStyles.btnReg, { backgroundColor: '#f39c12' }]}
                                onPress={() => registrar('salida')}
                            >
                                <Ionicons name="log-out-outline" size={24} color="white" />
                                <Text style={scanStyles.btnRegText}>SALIDA</Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            onPress={() => { setTrabajador(null); setScanned(false); }}
                            style={{ marginTop: 25 }}
                        >
                            <Text style={{ color: '#d63031', fontWeight: 'bold' }}>CANCELAR</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}
        </View>
    );
};

// --- PANTALLA: GESTIÓN DE PERSONAL ---
const GestionPersonal = ({ onBack, setView, setTrabajadorAEditar }) => {
    const [lista, setLista] = useState([]);
    const [filtro, setFiltro] = useState(''); // Estado para el buscador
    const [loading, setLoading] = useState(true);

    const cargar = async () => {
        setLoading(true);
        const { data } = await supabase.from('trabajadores').select('*').order('nombre_completo');
        setLista(data || []);
        setLoading(false);
    };

    useEffect(() => { cargar(); }, []);

    // Lógica de filtrado en tiempo real
    const listaFiltrada = lista.filter(item =>
        item.nombre_completo.toLowerCase().includes(filtro.toLowerCase()) ||
        item.dni.includes(filtro)
    );

    const toggleActivo = async (id, estadoActual) => {
        const { error } = await supabase.from('trabajadores').update({ activo: !estadoActual }).eq('id', id);
        if (error) Alert.alert("Error", "No se pudo cambiar el estado");
        else cargar();
    };

    const eliminar = (id, nombre) => {
        Alert.alert("Eliminar", `¿Estás seguro de borrar a ${nombre}? Esta acción no se puede deshacer.`, [
            { text: "Cancelar", style: 'cancel' },
            {
                text: "Eliminar", style: 'destructive', onPress: async () => {
                    const { error } = await supabase.from('trabajadores').delete().eq('id', id);
                    if (error) Alert.alert("Aviso", "No se puede borrar el registro porque tiene historial de asistencias.");
                    else cargar();
                }
            }
        ]);
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F8F9FA' }}>
            {/* CABECERA DE BÚSQUEDA */}
            <View style={{
                paddingHorizontal: 20,
                paddingBottom: 15,
                paddingTop: 10, // Un poco de espacio extra arriba
                backgroundColor: 'white',
                borderBottomWidth: 1,
                borderColor: '#eee'
            }}>
                <Text style={{ fontSize: 22, fontWeight: '900', color: '#1a1a1a', marginBottom: 15 }}>
                    Directorio
                </Text>
                <View style={gestStyles.searchBar}>
                    <Ionicons name="search" size={20} color="#999" />
                    <TextInput
                        placeholder="Buscar por nombre o DNI..."
                        style={{ flex: 1, marginLeft: 10, fontSize: 16 }}
                        value={filtro}
                        onChangeText={setFiltro}
                    />
                </View>
            </View>

            {loading ? (
                <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator size="large" color="#2e7d32" /></View>
            ) : (
                <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
                    {listaFiltrada.length > 0 ? listaFiltrada.map(item => (
                        <View key={item.id} style={[gestStyles.card, !item.activo && { opacity: 0.6 }]}>
                            <Image source={{ uri: item.foto_url }} style={gestStyles.avatar} />

                            <View style={{ flex: 1, marginLeft: 15 }}>
                                <Text style={gestStyles.nameText} numberOfLines={1}>{item.nombre_completo}</Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                                    <View style={[gestStyles.badge, { backgroundColor: item.nivel === 'primaria' ? '#e3f2fd' : '#fff3e0' }]}>
                                        <Text style={[gestStyles.badgeText, { color: item.nivel === 'primaria' ? '#1565c0' : '#e65100' }]}>
                                            {item.nivel?.toUpperCase()}
                                        </Text>
                                    </View>
                                    <Text style={{ fontSize: 12, color: '#999', marginLeft: 8 }}>DNI: {item.dni}</Text>
                                </View>
                            </View>

                            {/* ACCIONES */}
                            <View style={gestStyles.actionContainer}>
                                <TouchableOpacity
                                    onPress={() => { setTrabajadorAEditar(item); setView('registro'); }}
                                    style={gestStyles.actionBtn}
                                >
                                    <Ionicons name="pencil" size={18} color="#2e7d32" />
                                </TouchableOpacity>

                                <TouchableOpacity
                                    onPress={() => toggleActivo(item.id, item.activo)}
                                    style={gestStyles.actionBtn}
                                >
                                    <Ionicons
                                        name={item.activo ? "person-remove" : "person-add"}
                                        size={18}
                                        color={item.activo ? "#fbc02d" : "#4caf50"}
                                    />
                                </TouchableOpacity>

                                <TouchableOpacity
                                    onPress={() => eliminar(item.id, item.nombre_completo)}
                                    style={gestStyles.actionBtn}
                                >
                                    <Ionicons name="trash" size={18} color="#d63031" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    )) : (
                        <View style={{ alignItems: 'center', marginTop: 50 }}>
                            <Ionicons name="people-outline" size={80} color="#ddd" />
                            <Text style={{ color: '#999', marginTop: 10 }}>No se encontró personal</Text>
                        </View>
                    )}
                </ScrollView>
            )}

            {/* BOTÓN FLOTANTE O INFERIOR PARA VOLVER */}
            <TouchableOpacity style={gestStyles.btnFloating} onPress={onBack}>
                <Ionicons name="arrow-back" size={24} color="white" />
                <Text style={{ color: 'white', fontWeight: 'bold', marginLeft: 10 }}>VOLVER AL MENÚ</Text>
            </TouchableOpacity>
        </View>
    );
};

// --- PANTALLA: REPORTES ---
const ReportesScreen = ({ onBack }) => {
    const [registros, setRegistros] = useState([]);
    const [fecha, setFecha] = useState(new Date());
    const [show, setShow] = useState(false);
    const [loading, setLoading] = useState(false);
    const [filtro, setFiltro] = useState('todos');

    useEffect(() => { consultar(); }, [fecha]);

    const consultar = async () => {
        setLoading(true);
        const inicio = new Date(fecha); inicio.setHours(0, 0, 0, 0);
        const fin = new Date(fecha); fin.setHours(23, 59, 59, 999);
        const { data } = await supabase.from('asistencia')
            .select('fecha_hora, tipo, registrado_por, trabajadores(nombre_completo, dni, nivel)')
            .gte('fecha_hora', inicio.toISOString())
            .lte('fecha_hora', fin.toISOString())
            .order('fecha_hora', { ascending: false });

        setRegistros(data || []);
        setLoading(false);
    };

    const registrosAMostrar = registros.filter(r =>
        filtro === 'todos' ? true : r.tipo === filtro
    );

    const exportarExcel = async () => {
        if (registros.length === 0) return Alert.alert("Aviso", "No hay datos para exportar");
        try {
            let csv = "sep=;\n\ufeffNombre;DNI;Nivel;Tipo;Fecha;Hora;Validado Por\n";
            registros.forEach(r => {
                const d = new Date(r.fecha_hora);
                csv += `${r.trabajadores?.nombre_completo || 'N/A'};${r.trabajadores?.dni || 'N/A'};${r.trabajadores?.nivel || 'N/A'};${r.tipo?.toUpperCase() || 'N/A'};${d.toLocaleDateString()};${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })};${r.registrado_por || 'Sistema'}\n`;
            });

            const fileUri = FileSystem.cacheDirectory + `Reporte_${fecha.toISOString().split('T')[0]}.csv`;
            await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: 'utf8' });
            await Sharing.shareAsync(fileUri);
        } catch (e) {
            Alert.alert("Error", "No se pudo generar el archivo");
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F8F9FA' }}>
            {/* CABECERA DINÁMICA */}
            <View style={repStyles.headerCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                        <Text style={repStyles.title}>Historial</Text>
                        <TouchableOpacity onPress={() => setShow(true)} style={repStyles.dateSelector}>
                            <Ionicons name="calendar" size={16} color="#2e7d32" />
                            <Text style={repStyles.dateText}>{fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                            <Ionicons name="chevron-down" size={14} color="#2e7d32" />
                        </TouchableOpacity>
                    </View>
                    <TouchableOpacity style={repStyles.btnExport} onPress={exportarExcel}>
                        <Ionicons name="share-outline" size={20} color="white" />
                        <Text style={{ color: 'white', fontWeight: 'bold', marginLeft: 5 }}>Excel</Text>
                    </TouchableOpacity>
                </View>

                {/* FILTROS TIPO CAPSULA */}
                <View style={repStyles.filterRow}>
                    {['todos', 'entrada', 'salida'].map((f) => (
                        <TouchableOpacity
                            key={f}
                            onPress={() => setFiltro(f)}
                            style={[repStyles.filterTab, filtro === f && repStyles.filterTabActive]}
                        >
                            <Text style={[repStyles.filterTabText, filtro === f && { color: 'white' }]}>
                                {f.toUpperCase()}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            {show && (
                <DateTimePicker value={fecha} mode="date" display="default" onChange={(e, d) => { setShow(false); if (d) setFecha(d); }} />
            )}

            {/* LISTADO DE ASISTENCIAS */}
            <View style={{ flex: 1 }}>
                {loading ? <ActivityIndicator size="large" color="#2e7d32" style={{ marginTop: 50 }} /> : (
                    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
                        {registrosAMostrar.length > 0 ? registrosAMostrar.map((r, i) => (
                            <View key={i} style={repStyles.itemCard}>
                                <View style={[repStyles.indicator, { backgroundColor: r.tipo === 'entrada' ? '#4CAF50' : '#FF9800' }]} />
                                <View style={{ flex: 1, paddingLeft: 15 }}>
                                    <Text style={repStyles.nombreText}>{r.trabajadores?.nombre_completo}</Text>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                                        <Ionicons name="time-outline" size={12} color="#888" />
                                        <Text style={repStyles.infoText}>{new Date(r.fecha_hora).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                                        <Text style={{ color: '#DDD', marginHorizontal: 5 }}>|</Text>
                                        <Ionicons name="person-circle-outline" size={12} color="#888" />
                                        <Text style={repStyles.infoText}>Portero: {r.registrado_por || 'Admin'}</Text>
                                    </View>
                                </View>
                                <View style={{ alignItems: 'flex-end' }}>
                                    <Text style={[repStyles.tipoLabel, { color: r.tipo === 'entrada' ? '#2e7d32' : '#e65100' }]}>
                                        {r.tipo.toUpperCase()}
                                    </Text>
                                    <Text style={{ fontSize: 10, color: '#AAA' }}>{r.trabajadores?.nivel}</Text>
                                </View>
                            </View>
                        )) : (
                            <View style={{ alignItems: 'center', marginTop: 60 }}>
                                <Ionicons name="document-text-outline" size={70} color="#DDD" />
                                <Text style={{ color: '#999', marginTop: 10 }}>No hay registros para este día</Text>
                            </View>
                        )}
                    </ScrollView>
                )}
            </View>

            {/* BOTÓN VOLVER */}
            <TouchableOpacity style={repStyles.btnBack} onPress={onBack}>
                <Ionicons name="arrow-back" size={20} color="white" />
                <Text style={{ color: 'white', fontWeight: 'bold', marginLeft: 8 }}>VOLVER</Text>
            </TouchableOpacity>
        </View>
    );
};

const CrearUsuariosScreen = ({ onBack }) => {
    const [nuevoUser, setNuevoUser] = useState('');
    const [nuevoPass, setNuevoPass] = useState('');
    const [nuevoRol, setNuevoRol] = useState('portero');
    const [loading, setLoading] = useState(false);
    const [showPass, setShowPass] = useState(false); // Para mostrar/ocultar pass

    const crear = async () => {
        if (!nuevoUser || !nuevoPass) return Alert.alert("Atención", "Por favor, completa el nombre de usuario y la contraseña.");
        setLoading(true);

        try {
            const { error } = await supabase.rpc('registrar_usuario_seguro', {
                p_usuario: nuevoUser.trim().toLowerCase(),
                p_password: nuevoPass.trim(),
                p_rol: nuevoRol
            });

            if (error) {
                Alert.alert("Error", "El nombre de usuario ya está en uso o no tienes permisos suficientes.");
            } else {
                Alert.alert("Éxito", "Nuevo acceso configurado correctamente.");
                onBack();
            }
        } catch (err) {
            Alert.alert("Error", "Problema de conexión con el servidor.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <ScrollView style={{ flex: 1, backgroundColor: '#F8F9FA' }} contentContainerStyle={{ padding: 25 }}>
            {/* CABECERA */}
            <View style={{ marginBottom: 30 }}>
                <Text style={{ fontSize: 24, fontWeight: '900', color: '#1a1a1a' }}>Nuevos Accesos</Text>
                <Text style={{ color: '#666', fontSize: 14 }}>Define las credenciales para el personal administrativo.</Text>
            </View>

            {/* FORMULARIO EN TARJETA BLANCA */}
            <View style={userStyles.card}>
                <View style={{ marginBottom: 20 }}>
                    <Text style={userStyles.label}>Identificador de Usuario</Text>
                    <View style={userStyles.inputWrapper}>
                        <Ionicons name="person-outline" size={20} color="#999" />
                        <TextInput
                            placeholder="Ej. jperez_seguridad"
                            style={userStyles.input}
                            onChangeText={setNuevoUser}
                            autoCapitalize="none"
                            placeholderTextColor="#BBB"
                        />
                    </View>
                </View>

                <View style={{ marginBottom: 25 }}>
                    <Text style={userStyles.label}>Contraseña de Acceso</Text>
                    <View style={userStyles.inputWrapper}>
                        <Ionicons name="lock-closed-outline" size={20} color="#999" />
                        <TextInput
                            placeholder="Mínimo 6 caracteres"
                            style={userStyles.input}
                            onChangeText={setNuevoPass}
                            secureTextEntry={!showPass}
                            placeholderTextColor="#BBB"
                        />
                        <TouchableOpacity onPress={() => setShowPass(!showPass)}>
                            <Ionicons name={showPass ? "eye-off-outline" : "eye-outline"} size={20} color="#2e7d32" />
                        </TouchableOpacity>
                    </View>
                </View>

                <Text style={userStyles.label}>Nivel de Privilegios</Text>
                <View style={userStyles.rolContainer}>
                    <TouchableOpacity
                        style={[userStyles.rolBtn, nuevoRol === 'portero' && userStyles.rolBtnActive]}
                        onPress={() => setNuevoRol('portero')}
                    >
                        <Ionicons name="shield-outline" size={18} color={nuevoRol === 'portero' ? 'white' : '#666'} />
                        <Text style={[userStyles.rolText, nuevoRol === 'portero' && { color: 'white' }]}>Portero</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[userStyles.rolBtn, nuevoRol === 'admin' && userStyles.rolBtnActiveAdmin]}
                        onPress={() => setNuevoRol('admin')}
                    >
                        <Ionicons name="key-outline" size={18} color={nuevoRol === 'admin' ? 'white' : '#666'} />
                        <Text style={[userStyles.rolText, nuevoRol === 'admin' && { color: 'white' }]}>Admin</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* BOTONES */}
            <View style={{ marginTop: 30, gap: 10 }}>
                <TouchableOpacity style={userStyles.btnMain} onPress={crear} disabled={loading}>
                    {loading ? <ActivityIndicator color="white" /> : (
                        <>
                            <Ionicons name="person-add" size={20} color="white" />
                            <Text style={userStyles.btnTextMain}>CREAR CUENTA</Text>
                        </>
                    )}
                </TouchableOpacity>

                <TouchableOpacity style={userStyles.btnCancel} onPress={onBack}>
                    <Text style={{ color: '#888', fontWeight: 'bold' }}>CANCELAR</Text>
                </TouchableOpacity>
            </View>

            {/* INFO DE SEGURIDAD */}
            <View style={userStyles.infoBox}>
                <Ionicons name="information-circle" size={18} color="#1565c0" />
                <Text style={userStyles.infoText}>
                    Los administradores pueden ver reportes y gestionar personal. Los porteros solo tienen acceso al escáner.
                </Text>
            </View>
        </ScrollView>
    );
};

// =========================================================
// 4. ESTILOS (Hoja de estilos completa y ordenada)
// =========================================================
const styles = StyleSheet.create({
    // --- ESTRUCTURA GLOBAL Y HEADER ---
    container: {
        flex: 1,
        backgroundColor: '#F2F4F7'
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 25,
        paddingTop: 60,
        paddingBottom: 25,
        backgroundColor: '#2e7d32',
        borderBottomLeftRadius: 35,
        borderBottomRightRadius: 35,
        elevation: 10,
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 10,
    },
    headerTitle: {
        color: 'white',
        fontWeight: '900',
        fontSize: 20,
        letterSpacing: 0.8
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 30,
        backgroundColor: '#f8f9fa'
    },

    // --- ESTILOS DE LOGIN (PANTALLA DE ACCESO) ---
    loginContainer: {
        flex: 1,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 35
    },
    loginLogoContainer: {
        backgroundColor: '#e8f5e9',
        padding: 20,
        borderRadius: 100,
        marginBottom: 20
    },
    loginTitle: {
        fontSize: 30,
        fontWeight: '900',
        color: '#1a1a1a',
        marginBottom: 5
    },
    loginSubTitle: {
        fontSize: 16,
        color: '#666',
        marginBottom: 40
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f1f3f5',
        borderRadius: 15,
        marginBottom: 15,
        paddingHorizontal: 15,
        width: '100%',
        height: 60,
        borderWidth: 1,
        borderColor: '#e9ecef'
    },
    inputIcon: {
        marginRight: 10
    },
    loginInput: {
        flex: 1,
        color: '#333',
        fontSize: 16
    },
    loginButton: {
        backgroundColor: '#2e7d32',
        width: '100%',
        height: 60,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 10,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 5
    },
    loginButtonText: {
        color: 'white',
        fontSize: 18,
        fontWeight: 'bold',
        letterSpacing: 1
    },
    loginFooter: {
        marginTop: 50,
        color: '#adb5bd',
        fontSize: 12
    },

    // --- MENÚ PRINCIPAL (CARDS) ---
    cardMain: {
        backgroundColor: 'white',
        padding: 25,
        borderRadius: 25,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        borderWidth: 1,
        borderColor: '#e8f5e9',
    },
    card: {
        backgroundColor: 'white',
        padding: 18,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
        borderWidth: 1,
        borderColor: '#f0f0f0',
    },
    iconCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#e8f5e9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    iconSmall: {
        width: 45,
        height: 45,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardTitle: {
        color: '#2d3436',
        fontWeight: 'bold',
        fontSize: 16
    },
    cardSub: {
        color: '#95a5a6',
        fontSize: 12,
        marginTop: 2
    },
    cardText: {
        color: '#2d3436',
        fontWeight: '700',
        fontSize: 16,
        marginLeft: 10
    },

    // --- FORMULARIOS Y BOTONES GENERALES ---
    title: {
        fontSize: 32,
        color: '#2e7d32',
        fontWeight: '900',
        marginBottom: 10,
        letterSpacing: 1
    },
    subTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 20
    },
    input: {
        backgroundColor: '#ffffff',
        color: '#333',
        width: '100%',
        padding: 15,
        borderRadius: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#dcdde1',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1
    },
    button: {
        backgroundColor: '#2e7d32',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        width: '100%',
        marginTop: 10,
        shadowColor: '#2e7d32',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        elevation: 4
    },
    btnVolver: {
        backgroundColor: '#444',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 15
    },
    btnText: {
        color: 'white',
        fontWeight: '800',
        fontSize: 15
    },
    btnTextVolver: {
        color: '#57606f',
        fontWeight: '700'
    },
    btnMini: {
        backgroundColor: '#ddd',
        padding: 8,
        borderRadius: 5,
        flex: 1,
        alignItems: 'center'
    },
    btnActive: {
        backgroundColor: '#aa3bff'
    },
    btnFoto: {
        backgroundColor: '#ddd',
        height: 150,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        borderStyle: 'dashed',
        borderWidth: 1,
        borderColor: '#aaa'
    },

    // --- LISTAS (GESTIÓN Y REPORTES) ---
    itemLista: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        padding: 15,
        borderRadius: 16,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#F0F0F0'
    },
    nombreItem: {
        color: '#2d3436',
        fontWeight: 'bold',
        fontSize: 15
    },
    fotoMini: {
        width: 50,
        height: 50,
        borderRadius: 15,
        backgroundColor: '#eee'
    },
    btnAccionMini: {
        padding: 10,
        backgroundColor: '#333',
        borderRadius: 8,
        marginLeft: 5
    },

    // --- SCANNER Y PERFIL DE TRABAJADOR ---
    scannerContainer: {
        width: 280,
        height: 280,
        overflow: 'hidden',
        borderRadius: 30,
        borderWidth: 4,
        borderColor: '#2e7d32'
    },
    scanner: {
        flex: 1
    },
    profileCard: {
        backgroundColor: 'white',
        padding: 25,
        borderRadius: 25,
        alignItems: 'center',
        width: '85%',
        elevation: 15,
        shadowColor: '#000',
        shadowOpacity: 0.2
    },
    foto: {
        width: 120,
        height: 120,
        borderRadius: 60,
        marginBottom: 15,
        borderWidth: 2,
        borderColor: '#aa3bff'
    },
    nombre: {
        fontSize: 20,
        fontWeight: 'bold',
        textAlign: 'center'
    },
    btnAccion: {
        padding: 15,
        borderRadius: 10,
        flex: 1,
        alignItems: 'center'
    },

    // --- ESTILOS DEL CARNET DIGITAL ---
    
});
const regStyles = StyleSheet.create({
    photoContainer: {
        width: 130,
        height: 130,
        borderRadius: 65,
        backgroundColor: '#e8f5e9',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#2e7d32',
        borderStyle: 'dashed',
        overflow: 'visible'
    },
    photoImage: { width: '100%', height: '100%', borderRadius: 65 },
    editBadge: {
        position: 'absolute',
        bottom: 5,
        right: 5,
        backgroundColor: '#2e7d32',
        padding: 8,
        borderRadius: 20,
        elevation: 3
    },
    label: { fontSize: 13, fontWeight: '700', color: '#444', marginBottom: 8, marginLeft: 5 },
    input: {
        backgroundColor: 'white',
        padding: 15,
        borderRadius: 15,
        borderWidth: 1,
        borderColor: '#E1E4E8',
        fontSize: 16,
        color: '#333'
    },
    nivelContainer: { flexDirection: 'row', gap: 12 },
    nivelBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: 15,
        borderRadius: 15,
        backgroundColor: '#eee',
    },
    nivelBtnActive: { backgroundColor: '#2e7d32' },
    nivelText: { fontWeight: 'bold', color: '#666' },
    btnGuardar: {
        backgroundColor: '#2e7d32',
        padding: 18,
        borderRadius: 15,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
        elevation: 4
    },
    btnTextMain: { color: 'white', fontWeight: '900', fontSize: 16 },
    btnCancelar: {
        padding: 18,
        alignItems: 'center'
    }
});
const gestStyles = StyleSheet.create({
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f1f3f5',
        paddingHorizontal: 15,
        height: 50,
        borderRadius: 15,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        padding: 12, // Bajamos un poco de 15 a 12 para que sea más compacta
        borderRadius: 20,
        marginBottom: 12,
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 }
    },
    avatar: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#eee'
    },
    nameText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#2d3436'
    },
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    badgeText: {
        fontSize: 10,
        fontWeight: '900'
    },
    actionContainer: {
        flexDirection: 'row',
        gap: 8, // Aumentamos el espacio entre iconos
        borderLeftWidth: 1,
        borderColor: '#f0f0f0',
        paddingLeft: 10,
        marginLeft: 5, // Espacio entre el DNI y los botones
    },
    actionBtn: {
        padding: 8,
        backgroundColor: '#f8f9fa',
        borderRadius: 10,
    },
    btnFloating: {
        position: 'absolute',
        bottom: 60, // <--- Aumenta este número (estaba en 25) para subirlo más
        alignSelf: 'center',
        backgroundColor: '#2d3436',
        flexDirection: 'row',
        paddingHorizontal: 25,
        paddingVertical: 15,
        borderRadius: 30,
        elevation: 8, // Un poco más de sombra para que resalte al estar más arriba
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 5,
    },
});

const scanStyles = StyleSheet.create({
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
    unfocusedContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)' },
    middleContainer: { flexDirection: 'row', height: 280 },
    focusedContainer: { width: 280, position: 'relative' },
    bottomContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', paddingTop: 20 },
    corner: { position: 'absolute', width: 40, height: 40, borderColor: '#2e7d32' },
    instructionText: { color: 'white', fontSize: 16, textAlign: 'center', opacity: 0.8 },
    btnFlash: { position: 'absolute', top: 50, right: 30, backgroundColor: 'rgba(0,0,0,0.5)', padding: 15, borderRadius: 50 },
    btnClose: { position: 'absolute', top: 50, left: 30, backgroundColor: 'rgba(0,0,0,0.5)', padding: 15, borderRadius: 50 },
    resultContainer: { flex: 1, backgroundColor: '#2e7d32', justifyContent: 'center', alignItems: 'center', padding: 20 },
    profileCard: { backgroundColor: 'white', width: '100%', borderRadius: 30, padding: 30, alignItems: 'center', elevation: 20 },
    imageWrapper: { width: 140, height: 140, borderRadius: 70, borderWidth: 5, borderColor: '#e8f5e9', marginBottom: 15, overflow: 'hidden' },
    fullFoto: { width: '100%', height: '100%' },
    resNombre: { fontSize: 22, fontWeight: 'bold', color: '#2d3436', textAlign: 'center' },
    resBadge: { backgroundColor: '#f1f3f5', paddingHorizontal: 15, paddingVertical: 5, borderRadius: 10, marginTop: 10 },
    resBadgeText: { fontSize: 12, fontWeight: '900', color: '#666' },
    btnRow: { flexDirection: 'row', gap: 15, marginTop: 30 },
    btnReg: { flex: 1, height: 60, borderRadius: 15, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 8, elevation: 5 },
    btnRegText: { color: 'white', fontWeight: 'bold', fontSize: 14 }
});

const repStyles = StyleSheet.create({
    headerCard: {
        backgroundColor: 'white',
        padding: 25,
        paddingTop: 50,
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
        elevation: 10,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 10,
    },
    title: { fontSize: 24, fontWeight: '900', color: '#1a1a1a' },
    dateSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#e8f5e9',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
        marginTop: 5,
        gap: 5
    },
    dateText: { color: '#2e7d32', fontWeight: 'bold', fontSize: 14 },
    btnExport: {
        backgroundColor: '#1565c0',
        flexDirection: 'row',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderRadius: 12,
        alignItems: 'center',
        elevation: 4
    },
    filterRow: { flexDirection: 'row', gap: 8, marginTop: 20 },
    filterTab: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: '#f1f3f5',
        alignItems: 'center'
    },
    filterTabActive: { backgroundColor: '#2e7d32' },
    filterTabText: { fontSize: 11, fontWeight: 'bold', color: '#999' },
    itemCard: {
        flexDirection: 'row',
        backgroundColor: 'white',
        borderRadius: 18,
        padding: 15,
        marginBottom: 10,
        alignItems: 'center',
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.03,
        shadowOffset: { width: 0, height: 2 }
    },
    indicator: { width: 4, height: 35, borderRadius: 2 },
    nombreText: { fontSize: 15, fontWeight: 'bold', color: '#2d3436' },
    infoText: { fontSize: 11, color: '#888', marginLeft: 3 },
    tipoLabel: { fontSize: 11, fontWeight: '900' },
    btnBack: {
        position: 'absolute',
        bottom: 60,
        alignSelf: 'center',
        backgroundColor: '#2d3436',
        flexDirection: 'row',
        paddingHorizontal: 30,
        paddingVertical: 15,
        borderRadius: 30,
        elevation: 5
    }
});

const userStyles = StyleSheet.create({
    card: {
        backgroundColor: 'white',
        padding: 20,
        borderRadius: 25,
        elevation: 4,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 10,
    },
    label: { fontSize: 13, fontWeight: '700', color: '#444', marginBottom: 8, marginLeft: 5 },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F1F3F5',
        borderRadius: 15,
        paddingHorizontal: 15,
        height: 55,
    },
    input: { flex: 1, marginLeft: 10, fontSize: 16, color: '#333' },
    rolContainer: { flexDirection: 'row', gap: 12 },
    rolBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: 15,
        borderRadius: 15,
        backgroundColor: '#eee',
    },
    rolBtnActive: { backgroundColor: '#2e7d32' },
    rolBtnActiveAdmin: { backgroundColor: '#4527a0' }, // Un morado más serio para Admin
    rolText: { fontWeight: 'bold', color: '#666', fontSize: 13 },
    btnMain: {
        backgroundColor: '#1a1a1a',
        padding: 18,
        borderRadius: 15,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
        elevation: 4
    },
    btnTextMain: { color: 'white', fontWeight: '900', fontSize: 16 },
    btnCancel: { padding: 15, alignItems: 'center' },
    infoBox: {
        flexDirection: 'row',
        backgroundColor: '#e3f2fd',
        padding: 15,
        borderRadius: 15,
        marginTop: 40,
        gap: 10,
        alignItems: 'center'
    },
    infoText: { flex: 1, fontSize: 12, color: '#1565c0', lineHeight: 18 }
});

const carnetStyles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.85)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20
    },
    modalContent: { width: '100%', alignItems: 'center' },
    carnetCard: {
        width: 300,
        backgroundColor: 'white',
        borderRadius: 20,
        overflow: 'hidden',
        elevation: 15,
    },
    headerStrip: { height: 12, width: '100%' },
    cardBody: { padding: 20, alignItems: 'center' },
    orgTitle: { fontSize: 14, fontWeight: '900', color: '#1a1a1a', letterSpacing: 1 },
    orgSub: { fontSize: 10, color: '#666', marginBottom: 20 },
    fotoContainer: {
        width: 140,
        height: 140,
        borderRadius: 75,
        borderWidth: 4,
        padding: 4,
        marginBottom: 15,
    },
    foto: { width: '100%', height: '100%', borderRadius: 60 },
    nombre: {
        fontSize: 18,
        fontWeight: '900',
        color: '#1a1a1a',
        textAlign: 'center',
        paddingHorizontal: 10,
        marginBottom: 5
    },
    infoRow: { flexDirection: 'row', gap: 5, marginBottom: 10 },
    dniLabel: { fontSize: 12, color: '#888', fontWeight: 'bold' },
    dniValue: { fontSize: 12, color: '#333', fontWeight: 'bold' },
    nivelBadge: {
        paddingHorizontal: 15,
        paddingVertical: 5,
        borderRadius: 20,
        marginBottom: 20
    },
    nivelText: { fontSize: 11, fontWeight: '900' },
    qrSection: { alignItems: 'center', marginTop: 10 },
    qrBackground: {
        padding: 10,
        backgroundColor: '#F8F9FA',
        borderRadius: 15,
        borderWidth: 1,
        borderColor: '#EEE'
    },
    scanMe: { fontSize: 9, color: '#AAA', fontWeight: 'bold', marginTop: 8, letterSpacing: 1 },
    footerStrip: { height: 6, width: '100%', backgroundColor: '#F1F3F5', marginTop: 20 },
    actionButtons: { marginTop: 30, width: '100%', gap: 12 },
    btnShare: {
        backgroundColor: '#2e7d32',
        flexDirection: 'row',
        padding: 18,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10
    },
    btnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
    btnClose: { padding: 15, alignItems: 'center' },
    btnCloseText: { color: 'white', opacity: 0.7, fontWeight: 'bold' }
});