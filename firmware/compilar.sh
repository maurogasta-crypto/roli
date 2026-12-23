#!/bin/bash
# Compila roli_programa.ino para el Arduino UNO y deja firmware/roli_programa.json, lo que carga «Cargar por USB» (cargador.js). Correrlo CADA VEZ que cambia el .ino.
# Uso: bash firmware/compilar.sh     Necesita lo mismo que pruebas/tamano.sh (avr-gcc 7.3 y el core 1.8.6: los del Arduino IDE).
set -e; cd "$(dirname "$0")"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
SALIDA="$T/p.elf" bash ../pruebas/tamano.sh roli_programa.ino
avr-objcopy -O binary -R .eeprom "$T/p.elf" "$T/p.bin"
node -e '
const fs=require("fs"),c=require("crypto"),h=(b)=>c.createHash("sha256").update(b).digest("hex"),b=fs.readFileSync(process.argv[1]),i=fs.readFileSync("roli_programa.ino");
fs.writeFileSync("roli_programa.json",JSON.stringify({para:"Arduino UNO (ATmega328P)",ino:h(i),bytes:b.length,sha:h(b),bin:b.toString("base64")})+"\n");console.log("roli_programa.json: "+b.length+" bytes");' "$T/p.bin"
