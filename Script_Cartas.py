import requests
import json
import time

def fetch_bt01_cards():
    all_cards = []
    page = 1
    
    while True: # Bucle infinito que romperemos cuando no haya más datos
        # Insertamos el número de página dinámicamente en la URL
        api_url = f"https://digimoncard.io/api/cards/database?page={page}&series=Digimon+Card+Game&setname=BT-01%3A+Booster+New+Evolution&sort=card_number&sortdirection=asc"
        
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        print(f"Descargando página {page}...")
        
        try:
            response = requests.get(api_url, headers=headers)
            response.raise_for_status()
            
            json_data = response.json()
            cards_array = json_data.get("data", [])
            
            # Si el array "data" viene vacío, significa que llegamos al final
            if not cards_array:
                break
                
            for card in cards_array:
                # Mapeamos los campos del JSON a nuestro formato de base de datos
                all_cards.append({
                    "card_number": card.get("card_number"),
                    "name": card.get("name"),
                    "color": card.get("color"),
                    "card_type": card.get("type"),         # En el JSON se llama "type"
                    "rarity": card.get("rarity"),
                    "level": card.get("level"),
                    "play_cost": card.get("play_cost"),
                    "dp": card.get("dp"),
                    # Usamos el efecto limpio sin texto de reglas extra si existe
                    "effect": card.get("main_effect_without_rules") or card.get("main_effect"),
                    "inherited_effect": card.get("source_effect"),
                    "image_url": card.get("image_url")
                })
            
            page += 1
            time.sleep(1) # Pausa de 1 segundo para ser respetuosos con su servidor
            
        except Exception as e:
            print(f"Error en la página {page}: {e}")
            break
            
    return all_cards

def main():
    print("Iniciando extracción de datos de BT-01...")
    datos = fetch_bt01_cards()
    
    if datos:
        filename = "alysion_bt01_listo_para_mysql.json"
        with open(filename, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=4)
        print(f"\n¡Misión cumplida! Se han extraído {len(datos)} cartas y guardado en '{filename}'.")
    else:
        print("\nNo se pudieron extraer datos.")

if __name__ == "__main__":
    main()