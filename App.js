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

// =========================================================
// 2. COMPONENTE PRINCIPAL (App)
// =========================================================
export default function App() {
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
                    <Text style={{ color: '#aa3bff', fontSize: 12, fontWeight: 'bold' }}>{userRole?.toUpperCase()}</Text>
                </View>
                <TouchableOpacity onPress={() => { supabase.auth.signOut(); setSession(null); }}>
                    <Text style={{ color: '#ff4444', fontWeight: 'bold' }}>Salir</Text>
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
            Alert.alert("Error", "No se pudo generar el carnet.");
        }
    };

    return (
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                <ViewShot ref={viewShotRef} options={{ format: "png", quality: 1.0 }}>
                    <View style={styles.carnetCard}>
                        <View style={styles.carnetHeader}>
                            <Text style={styles.carnetHeaderText}>FOTOCHECK DE ACCESO</Text>
                            <Text style={styles.carnetHeaderSub}>CAFETERÍA</Text>
                        </View>
                        <Image source={{ uri: trabajador.foto_url }} style={styles.carnetFoto} />
                        <Text style={styles.carnetNombre}>{trabajador.nombre_completo.toUpperCase()}</Text>
                        <Text style={styles.carnetDni}>DNI: {trabajador.dni}</Text>
                        <View style={[styles.badge, { backgroundColor: trabajador.nivel === 'primaria' ? '#4CAF50' : '#aa3bff' }]}>
                            <Text style={styles.badgeText}>{trabajador.nivel.toUpperCase()}</Text>
                        </View>
                        <View style={styles.qrBox}>
                            <QRCode value={trabajador.id} size={110} />
                        </View>
                    </View>
                </ViewShot>
                <TouchableOpacity style={styles.btnDescargar} onPress={descargarCarnet}>
                    <Text style={styles.btnText}>📥 GUARDAR / COMPARTIR</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnCerrarCarnet} onPress={onClose}>
                    <Text style={styles.btnText}>CERRAR</Text>
                </TouchableOpacity>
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
    <ScrollView contentContainerStyle={{ padding: 20, gap: 15 }}>
        <TouchableOpacity style={styles.card} onPress={() => setView('scanner')}>
            <Text style={styles.cardText}>📸 Escáner de Asistencia </Text>
        </TouchableOpacity>
        {userRole === 'admin' && (
            <>
                <TouchableOpacity style={[styles.card, { backgroundColor: '#4CAF50' }]} onPress={() => setView('registro')}>
                    <Text style={styles.cardText}>➕ Registrar Nuevo Personal</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.card, { backgroundColor: '#2e7d32' }]} onPress={() => setView('gestion')}>
                    <Text style={styles.cardText}>👥 Gestión de Personal </Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.card, { backgroundColor: '#1565c0' }]} onPress={() => setView('reportes')}>
                    <Text style={styles.cardText}>📊 Reportes y Exportación </Text>
                </TouchableOpacity>
                {/* BOTÓN PARA CREAR ADMINS O PORTEROS */}
                <TouchableOpacity style={[styles.card, { backgroundColor: '#6200ee' }]} onPress={() => setView('usuarios')}>
                    <Text style={styles.cardText}>🔐 Crear Usuarios / Roles</Text>
                </TouchableOpacity>
            </>
        )}
    </ScrollView>
);

// --- PANTALLA: REGISTRO DE PERSONAL ---
const RegistroPersonal = ({ onBack, onSuccess, edicion = null, session }) => { // Agregamos session como prop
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
        if (!nombre || !dni || !imagen) return Alert.alert("Error", "Completa todos los campos y la foto");
        setLoading(true);

        try {
            let publicUrl = imagen.uri;

            // SOLO SUBIR SI ES UNA FOTO NUEVA (No una URL de internet)
            if (nuevaFoto && imagen.uri) {
                const fileName = `${Date.now()}-${dni}.jpg`;
                const formData = new FormData();

                // IMPORTANTE: Estructura correcta para subir desde React Native
                formData.append('file', {
                    uri: Platform.OS === 'ios' ? imagen.uri.replace('file://', '') : imagen.uri,
                    name: fileName,
                    type: 'image/jpeg',
                });

                const { data: uploadData, error: uploadError } = await supabase.storage
                    .from('fotos_personal') // Asegúrate que este sea el nombre exacto en Supabase
                    .upload(fileName, formData, {
                        contentType: 'image/jpeg',
                        upsert: true
                    });

                if (uploadError) throw uploadError;

                // Obtener la URL pública real
                const { data: urlData } = supabase.storage
                    .from('fotos_personal')
                    .getPublicUrl(fileName);

                publicUrl = urlData.publicUrl;
            }

            // 2. INSERTAR O ACTUALIZAR EN LA TABLA
            const payload = {
                nombre_completo: nombre, // Revisa si en tu tabla es 'nombre' o 'nombre_completo'
                dni: dni,
                nivel: nivel, // Guardamos nivel en la columna cargo
                foto_url: publicUrl,
                creado_por: session?.usuario || 'admin_manual' // Auditoría
            };

            let res;
            if (edicion) {
                res = await supabase.from('trabajadores').update(payload).eq('id', edicion.id).select().single();
            } else {
                res = await supabase.from('trabajadores').insert([payload]).select().single();
            }

            if (res.error) throw res.error;

            Alert.alert("Éxito", "Trabajador guardado correctamente");
            onSuccess(res.data); // Esto dispara el carnet con la foto nueva

        } catch (error) {
            console.error("Error completo:", error);
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    };

    // ... resto del return (se mantiene igual)

    return (
        <ScrollView contentContainerStyle={{ padding: 20 }}>
            <Text style={[styles.subTitle, { color: '#333' }]}>{edicion ? 'Editar Personal' : 'Nuevo Personal'}</Text>
            <TextInput value={nombre} placeholder="Nombre" style={styles.input} onChangeText={setNombre} placeholderTextColor="#888" />
            <TextInput value={dni} placeholder="DNI" style={styles.input} keyboardType="numeric" onChangeText={setDni} placeholderTextColor="#888" />
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
                <TouchableOpacity style={[styles.btnMini, nivel === 'primaria' && styles.btnActive]} onPress={() => setNivel('primaria')}><Text style={styles.btnText}>Primaria</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.btnMini, nivel === 'secundaria' && styles.btnActive]} onPress={() => setNivel('secundaria')}><Text style={styles.btnText}>Secundaria</Text></TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.btnFoto} onPress={seleccionarImagen}>
                {imagen ? <Image source={{ uri: imagen.uri }} style={{ width: '100%', height: '100%', borderRadius: 10 }} /> : <Text style={{ color: 'white' }}>📸 Seleccionar Foto</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, { marginTop: 20 }]} onPress={guardar} disabled={loading}>
                {loading ? <ActivityIndicator color="white" /> : <Text style={styles.btnText}>GUARDAR</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnVolver} onPress={onBack}><Text style={styles.btnText}>CANCELAR</Text></TouchableOpacity>
        </ScrollView>
    );
};

// --- PANTALLA: ESCÁNER ---
const ScannerComponent = ({ onBack, session }) => { // Agregamos session como prop
    const [permission, requestPermission] = useCameraPermissions();
    const [scanned, setScanned] = useState(false);
    const [trabajador, setTrabajador] = useState(null);

    if (!permission?.granted) return (

        <View style={styles.center}>

            <TouchableOpacity style={styles.button} onPress={requestPermission}>

                <Text style={styles.btnText}>Permitir Cámara</Text>

            </TouchableOpacity>

        </View>

    );

    const handleScan = async ({ data }) => {
        if (scanned || !data) return;
        setScanned(true);
        try {
            // Buscamos al trabajador por ID (el ID que viene del QR)
            const { data: t, error } = await supabase.from('trabajadores').select('*').eq('id', data).single();
            if (t && t.activo) {
                setTrabajador(t);
            } else {
                Alert.alert("Error", t ? "Personal Inactivo" : "QR No registrado");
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

            // Rango de hoy para comparar
            const inicioDia = new Date();
            inicioDia.setHours(0, 0, 0, 0);
            const finDia = new Date();
            finDia.setHours(23, 59, 59, 999);

            // 1. Validar registros previos usando TU columna 'fecha_hora'
            const { data: registrosHoy, error: errorConsulta } = await supabase
                .from('asistencia')
                .select('tipo')
                .eq('trabajador_id', trabajador.id)
                .gte('fecha_hora', inicioDia.toISOString())
                .lte('fecha_hora', finDia.toISOString());

            if (errorConsulta) throw errorConsulta;

            const yaEntro = registrosHoy?.some(r => r.tipo === 'entrada');
            const yaSalio = registrosHoy?.some(r => r.tipo === 'salida');

            // Validaciones lógicas
            if (tipo === 'entrada' && yaEntro) {
                return Alert.alert("Aviso", "Ya registró su ENTRADA hoy.");
            }
            if (tipo === 'salida') {
                if (!yaEntro) return Alert.alert("Error", "Debe marcar ENTRADA primero.");
                if (yaSalio) return Alert.alert("Aviso", "Ya registró su SALIDA hoy.");
            }

            // 2. INSERTAR (Coincidiendo exactamente con tu imagen)
            const { error: errorInsert } = await supabase
                .from('asistencia')
                .insert([{
                    trabajador_id: trabajador.id,
                    tipo: tipo,
                    fecha_hora: ahora.toISOString(),
                    registrado_por: session?.usuario || 'Admin'
                }]);

            if (errorInsert) throw errorInsert;

            Alert.alert("Éxito", `${tipo.toUpperCase()} guardada correctamente.`);
            setTrabajador(null);
            setScanned(false);

        } catch (e) {
            console.error("DETALLE DEL ERROR:", e);
            Alert.alert("Error", "Problema con la base de datos. Mira la terminal.");
        }
    };

    return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}>
            {!trabajador ? (
                <View style={styles.scannerContainer}>
                    <CameraView
                        style={styles.scanner}
                        onBarcodeScanned={scanned ? undefined : handleScan}
                        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                    />
                </View>
            ) : (
                <View style={styles.profileCard}>
                    {trabajador.foto_url && <Image source={{ uri: trabajador.foto_url }} style={styles.foto} />}
                    <Text style={[styles.nombre, { color: '#333' }]}>{trabajador.nombre_completo || 'Cargando...'}</Text>
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 25 }}>
                        <TouchableOpacity style={[styles.btnAccion, { backgroundColor: '#4CAF50' }]} onPress={() => registrar('entrada')}>
                            <Text style={styles.btnText}>ENTRADA</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.btnAccion, { backgroundColor: '#FF9800' }]} onPress={() => registrar('salida')}>
                            <Text style={styles.btnText}>SALIDA</Text>
                        </TouchableOpacity>
                    </View>
                    <TouchableOpacity onPress={() => { setTrabajador(null); setScanned(false); }} style={{ marginTop: 20 }}>
                        <Text style={{ color: '#888' }}>Cancelar</Text>
                    </TouchableOpacity>
                </View>
            )}
            <TouchableOpacity style={[styles.btnVolver, { marginTop: 20 }]} onPress={onBack}>
                <Text style={styles.btnText}>CERRAR</Text>
            </TouchableOpacity>
        </View>
    );
};

// --- PANTALLA: GESTIÓN DE PERSONAL ---
const GestionPersonal = ({ onBack, setView, setTrabajadorAEditar }) => {
    const [lista, setLista] = useState([]);
    const [loading, setLoading] = useState(true);

    const cargar = async () => {
        setLoading(true);
        const { data } = await supabase.from('trabajadores').select('*').order('nombre_completo');
        setLista(data || []);
        setLoading(false);
    };

    useEffect(() => { cargar(); }, []);

    const toggleActivo = async (id, estadoActual) => {
        const { error } = await supabase.from('trabajadores').update({ activo: !estadoActual }).eq('id', id);
        if (error) Alert.alert("Error", "No se pudo cambiar el estado");
        else cargar();
    };

    const eliminar = (id, nombre) => {
        Alert.alert("Eliminar", `¿Borrar a ${nombre}?`, [
            { text: "No" },
            {
                text: "Sí, borrar", style: 'destructive', onPress: async () => {
                    const { error } = await supabase.from('trabajadores').delete().eq('id', id);
                    if (error) Alert.alert("Error", "No se puede borrar si tiene asistencias.");
                    else cargar();
                }
            }
        ]);
    };

    return (
        <View style={{ flex: 1, padding: 20 }}>
            <Text style={[styles.subTitle, { color: '#333' }]}>Gestión de Personal</Text>
            {loading ? <ActivityIndicator color="#aa3bff" /> : (
                <ScrollView>
                    {lista.map(item => (
                        <View key={item.id} style={[styles.itemLista, !item.activo && { opacity: 0.5 }]}>
                            <Image source={{ uri: item.foto_url }} style={styles.fotoMini} />
                            <View style={{ flex: 1, marginLeft: 10 }}>
                                <Text style={styles.nombreItem}>{item.nombre_completo}</Text>
                                <Text style={{ color: item.activo ? '#4CAF50' : '#FF5252', fontSize: 10, fontWeight: 'bold' }}>
                                    {item.activo ? "● ACTIVO" : "● BLOQUEADO"}
                                </Text>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 5 }}>
                                <TouchableOpacity onPress={() => { setTrabajadorAEditar(item); setView('registro'); }} style={styles.btnAccionMini}><Text>✏️</Text></TouchableOpacity>
                                <TouchableOpacity onPress={() => toggleActivo(item.id, item.activo)} style={styles.btnAccionMini}><Text>{item.activo ? "🚫" : "✅"}</Text></TouchableOpacity>
                                <TouchableOpacity onPress={() => eliminar(item.id, item.nombre_completo)} style={styles.btnAccionMini}><Text>🗑️</Text></TouchableOpacity>
                            </View>
                        </View>
                    ))}
                </ScrollView>
            )}
            <TouchableOpacity style={styles.btnVolver} onPress={onBack}><Text style={styles.btnText}>VOLVER</Text></TouchableOpacity>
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

    // Lógica de filtrado local
    const registrosAMostrar = registros.filter(r => 
        filtro === 'todos' ? true : r.tipo === filtro
    );

    const exportarExcel = async () => {
        if (registros.length === 0) return Alert.alert("Aviso", "No hay datos");
        try {
            // "sep=;" soluciona el problema de las columnas en Excel
            let csv = "sep=;\n\ufeffNombre;DNI;Nivel;Tipo;Fecha;Hora;Validado Por\n";

            registros.forEach(r => {
                const d = new Date(r.fecha_hora);
                const nombre = r.trabajadores?.nombre_completo || 'N/A';
                const dni = r.trabajadores?.dni || 'N/A';
                const nivel = r.trabajadores?.nivel || 'N/A';
                const tipo = r.tipo?.toUpperCase() || 'N/A';
                const fechaTexto = d.toLocaleDateString();
                const horaTexto = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const validadoPor = r.registrado_por || 'Sistema';

                csv += `${nombre};${dni};${nivel};${tipo};${fechaTexto};${horaTexto};${validadoPor}\n`;
            });

            const fileUri = FileSystem.cacheDirectory + 'Reporte_Asistencia.csv';
            await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: 'utf8' });
            await Sharing.shareAsync(fileUri);
        } catch (e) {
            Alert.alert("Error", "No se pudo compartir");
        }
    };

    return (
        <View style={{ flex: 1, padding: 20 }}>
            <Text style={[styles.subTitle, { color: '#333' }]}>Reporte de Asistencia</Text>
            
            <TouchableOpacity style={styles.card} onPress={() => setShow(true)}>
                <Text style={styles.cardText}>📅 Fecha: {fecha.toLocaleDateString()}</Text>
            </TouchableOpacity>

            {/* --- BLOQUE DE BOTONES DE FILTRO (Faltaba esto) --- */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                {['todos', 'entrada', 'salida'].map((f) => (
                    <TouchableOpacity 
                        key={f}
                        onPress={() => setFiltro(f)}
                        style={{
                            flex: 1,
                            padding: 8,
                            borderRadius: 8,
                            backgroundColor: filtro === f ? '#aa3bff' : '#eee',
                            alignItems: 'center'
                        }}
                    >
                        <Text style={{ color: filtro === f ? 'white' : '#666', fontWeight: 'bold', textTransform: 'capitalize' }}>
                            {f}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {show && (
                <DateTimePicker value={fecha} mode="date" display="default" onChange={(e, d) => { setShow(false); if (d) setFecha(d); }} />
            )}

            <View style={{ flex: 1, marginTop: 15 }}>
                {loading ? <ActivityIndicator color="#aa3bff" /> : (
                    <ScrollView>
                        {/* AQUÍ CAMBIAMOS A registrosAMostrar */}
                        {registrosAMostrar.map((r, i) => (
                            <View key={i} style={styles.itemLista}>
                                <View style={{ flex: 1 }}>
                                    <Text style={{ color: 'white', fontWeight: 'bold' }}>{r.trabajadores?.nombre_completo}</Text>
                                    <View style={{ flexDirection: 'row', gap: 10 }}>
                                        <Text style={{ color: '#888', fontSize: 11 }}>{new Date(r.fecha_hora).toLocaleTimeString()}</Text>
                                        <Text style={{ color: '#666', fontSize: 11 }}>By: {r.registrado_por || 'Admin'}</Text>
                                    </View>
                                </View>
                                <Text style={{ color: r.tipo === 'entrada' ? '#4CAF50' : '#FF9800', fontWeight: 'bold' }}>{r.tipo.toUpperCase()}</Text>
                            </View>
                        ))}
                    </ScrollView>
                )}
            </View>

            <TouchableOpacity style={[styles.button, { backgroundColor: '#1565c0', marginBottom: 10 }]} onPress={exportarExcel}>
                <Text style={styles.btnText}>📥 GENERAR EXCEL (CSV)</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnVolver} onPress={onBack}><Text style={styles.btnText}>VOLVER</Text></TouchableOpacity>
        </View>
    );
};

const CrearUsuariosScreen = ({ onBack }) => {
    const [nuevoUser, setNuevoUser] = useState('');
    const [nuevoPass, setNuevoPass] = useState('');
    const [nuevoRol, setNuevoRol] = useState('portero');
    const [loading, setLoading] = useState(false);

    const crear = async () => {
        if (!nuevoUser || !nuevoPass) return Alert.alert("Error", "Completa todos los campos");
        setLoading(true);

        try {
            // Llamamos a la función segura que creaste en el paso 1 (registrar_usuario_seguro)
            const { error } = await supabase.rpc('registrar_usuario_seguro', {
                p_usuario: nuevoUser.trim().toLowerCase(),
                p_password: nuevoPass.trim(),
                p_rol: nuevoRol
            });

            if (error) {
                Alert.alert("Error", "El usuario ya existe o hubo un error");
            } else {
                Alert.alert("Éxito", "Usuario creado con encriptación");
                onBack();
            }
        } catch (err) {
            Alert.alert("Error de conexión");
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={{ flex: 1, padding: 20, backgroundColor: '#fff' }}>
            <Text style={styles.subTitle}>Configuración de Accesos</Text>
            <TextInput
                placeholder="Nombre de Usuario"
                style={styles.input}
                onChangeText={setNuevoUser}
                autoCapitalize="none"
                placeholderTextColor="#888"
            />
            <TextInput
                placeholder="Contraseña"
                style={styles.input}
                onChangeText={setNuevoPass}
                secureTextEntry
                placeholderTextColor="#888"
            />

            <Text style={{ marginBottom: 10, fontWeight: 'bold', color: '#555' }}>Selecciona el Rol:</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
                <TouchableOpacity
                    style={[styles.btnMini, nuevoRol === 'portero' && { backgroundColor: '#6200ee' }]}
                    onPress={() => setNuevoRol('portero')}
                >
                    <Text style={{ color: 'white', fontWeight: 'bold' }}>Portero</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.btnMini, nuevoRol === 'admin' && { backgroundColor: '#aa3bff' }]}
                    onPress={() => setNuevoRol('admin')}
                >
                    <Text style={{ color: 'white', fontWeight: 'bold' }}>Administrador</Text>
                </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.button} onPress={crear} disabled={loading}>
                {loading ? <ActivityIndicator color="white" /> : <Text style={styles.btnText}>REGISTRAR USUARIO</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnVolver} onPress={onBack}>
                <Text style={styles.btnText}>CANCELAR</Text>
            </TouchableOpacity>
        </View>
    );
};

// =========================================================
// 4. ESTILOS (Hoja de estilos completa)
// =========================================================
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    header: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 20, backgroundColor: '#2e7d32' },
    headerTitle: { color: 'white', fontWeight: 'bold' },
    // --- ESTILOS DE LOGIN ---
    center: {
        flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, backgroundColor: '#f8f9fa' // Fondo claro y limpio
    },
    title: {
        fontSize: 32, color: '#2e7d32', // Verde como el headerfontWeight: '900', marginBottom: 10,letterSpacing: 1
    },
    subTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 20 }, input: {
        backgroundColor: '#ffffff', color: '#333', width: '100%', padding: 18, borderRadius: 15, // Más redondeado
        marginBottom: 15, borderWidth: 1, borderColor: '#ddd',
        // Sombra suave para que resalte
        elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2,
    },
    button: {
        backgroundColor: '#2e7d32', padding: 18, borderRadius: 15, alignItems: 'center', width: '100%', marginTop: 10, elevation: 5
    },
    // --- ESTILOS ESPECÍFICOS DE LOGIN (PUNTO 3) ---
    loginContainer: {
        flex: 1, backgroundColor: '#ffffff', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 35,
    },
    loginLogoContainer: {
        backgroundColor: '#e8f5e9', padding: 20, borderRadius: 100, marginBottom: 20,
    },
    loginTitle: {
        fontSize: 30, fontWeight: '900', color: '#1a1a1a', marginBottom: 5,
    },
    loginSubTitle: {
        fontSize: 16, color: '#666', marginBottom: 40,
    },
    inputWrapper: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f3f5', borderRadius: 15, marginBottom: 15, paddingHorizontal: 15, width: '100%', height: 60, borderWidth: 1, borderColor: '#e9ecef',
    },
    inputIcon: {
        marginRight: 10,
    },
    loginInput: {
        flex: 1, color: '#333', fontSize: 16,
    },
    loginButton: {
        backgroundColor: '#2e7d32', width: '100%', height: 60, borderRadius: 15, justifyContent: 'center', alignItems: 'center', marginTop: 10, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 5,
    },
    loginButtonText: {
        color: 'white', fontSize: 18, fontWeight: 'bold', letterSpacing: 1,
    },
    loginFooter: {
        marginTop: 50, color: '#adb5bd', fontSize: 12,
    },
    btnText: { color: 'white', fontWeight: 'bold' },
    card: { backgroundColor: '#2a2a2a', padding: 15, borderRadius: 10, alignItems: 'center', marginBottom: 10 },
    cardText: { color: 'white', fontWeight: 'bold' },
    scannerContainer: { width: 300, height: 300, overflow: 'hidden', borderRadius: 20, borderWidth: 2, borderColor: '#aa3bff' },
    scanner: { flex: 1 },
    profileCard: { backgroundColor: 'white', padding: 30, borderRadius: 20, alignItems: 'center', width: '90%', elevation: 10 },
    foto: { width: 120, height: 120, borderRadius: 60, marginBottom: 15, borderWidth: 2, borderColor: '#aa3bff' },
    nombre: { fontSize: 20, fontWeight: 'bold', textAlign: 'center' },
    btnAccion: { padding: 15, borderRadius: 10, flex: 1, alignItems: 'center' },
    btnVolver: { backgroundColor: '#444', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 10 },
    itemLista: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1f1f1f', padding: 12, borderRadius: 12, marginBottom: 8 },
    fotoMini: { width: 45, height: 45, borderRadius: 22.5 },
    nombreItem: { color: 'white', fontWeight: 'bold', fontSize: 14 },
    btnMini: { backgroundColor: '#ddd', padding: 8, borderRadius: 5, flex: 1, alignItems: 'center' },
    btnActive: { backgroundColor: '#aa3bff' },
    btnFoto: { backgroundColor: '#ddd', height: 150, borderRadius: 10, justifyContent: 'center', alignItems: 'center', borderStyle: 'dashed', borderWidth: 1, borderColor: '#aaa' },
    btnAccionMini: { padding: 10, backgroundColor: '#333', borderRadius: 8, marginLeft: 5 },

    // --- ESTILOS DEL CARNET ---
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center' },
    modalContent: { width: '90%', alignItems: 'center' },
    carnetCard: { width: 300, height: 480, backgroundColor: 'white', borderRadius: 20, alignItems: 'center', overflow: 'hidden' },
    carnetHeader: { backgroundColor: '#aa3bff', width: '100%', padding: 15, alignItems: 'center' },
    carnetHeaderText: { color: 'white', fontWeight: 'bold', fontSize: 14 },
    carnetHeaderSub: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: 'bold' },
    carnetFoto: { width: 120, height: 120, borderRadius: 60, marginTop: 20, borderWidth: 3, borderColor: '#aa3bff' },
    carnetNombre: { marginTop: 15, fontSize: 18, fontWeight: 'bold', textAlign: 'center', color: '#333', paddingHorizontal: 10 },
    carnetDni: { fontSize: 14, color: '#666' },
    badge: { paddingHorizontal: 15, paddingVertical: 5, borderRadius: 20, marginTop: 10 },
    badgeText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
    qrBox: { marginTop: 20, padding: 10, backgroundColor: 'white', elevation: 3, borderRadius: 10 },
    btnDescargar: { backgroundColor: '#2e7d32', padding: 15, borderRadius: 10, width: '100%', alignItems: 'center', marginTop: 25 },
    btnCerrarCarnet: { backgroundColor: '#444', padding: 15, borderRadius: 10, width: '100%', alignItems: 'center', marginTop: 10 },
});