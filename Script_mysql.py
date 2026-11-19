import json
import mysql.connector
from mysql.connector import Error

def poblar_base_de_datos():
    try:
        # 1. Conexión a tu MySQL local (Ajusta tu contraseña)
        conexion = mysql.connector.connect(
            host='localhost',
            database='alysion_tcg',
            user='root',             # Tu usuario de Workbench
            password='Contraseña'   # PON AQUÍ TU CONTRASEÑA DE MYSQL
        )

        if conexion.is_connected():
            cursor = conexion.cursor()
            
            # 2. Crear la expansión BT-01 si no existe
            # Usamos IGNORE por si ejecutas el script 2 veces, que no dé error por UNIQUE
            cursor.execute("""
                INSERT IGNORE INTO sets (set_code, name, release_date) 
                VALUES ('BT-01', 'New Evolution', '2020-05-15')
            """)
            
            # Obtener el ID interno (set_id) que MySQL le ha dado a BT-01
            cursor.execute("SELECT id FROM sets WHERE set_code = 'BT-01'")
            set_id = cursor.fetchone()[0]
            print(f"Set BT-01 detectado con el ID: {set_id}")

            # 3. Leer el archivo JSON
            with open('alysion_bt01_listo_para_mysql.json', 'r', encoding='utf-8') as file:
                cards = json.load(file)

            # 4. Preparar la consulta SQL parametrizada (%s protege contra inyecciones SQL)
            insert_query = """
                INSERT IGNORE INTO cards 
                (card_number, set_id, name, color, card_type, rarity, level, play_cost, dp, effect, inherited_effect, image_url)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """
            
            # 5. Formatear los datos como una lista de tuplas
            datos_a_insertar = []
            for c in cards:
                datos_a_insertar.append((
                    c.get("card_number"),
                    set_id, # Usamos la clave foránea que obtuvimos arriba
                    c.get("name"),
                    c.get("color"),
                    c.get("card_type"),
                    c.get("rarity"),
                    c.get("level"),
                    c.get("play_cost"),
                    c.get("dp"),
                    c.get("effect"),
                    c.get("inherited_effect"),
                    c.get("image_url")
                ))

            # executemany envía todo el bloque a MySQL de una sola vez (es rapidísimo)
            cursor.executemany(insert_query, datos_a_insertar)
            conexion.commit() # ¡Importante! Sin commit, los cambios no se guardan
            
            print(f"¡Éxito! Se han insertado {cursor.rowcount} cartas en la base de datos.")

    except Error as e:
        print(f"Error al conectar a MySQL: {e}")
    finally:
        # 6. Cerrar siempre la conexión al terminar
        if 'conexion' in locals() and conexion.is_connected():
            cursor.close()
            conexion.close()
            print("Conexión a MySQL cerrada.")

if __name__ == '__main__':
    poblar_base_de_datos()