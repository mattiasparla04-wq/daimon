# Daimon Eyes — Perception Micro-Agents

Questi script catturano screenshot periodici dai tuoi dispositivi e li inviano a Daimon per l'analisi visiva.

## Setup

### Variabili d'ambiente
```
DAIMON_URL=https://tuo-server:3000/api/perception/eye
DAIMON_KEY=la-tua-api-key
```

### Mac/Linux (eye.sh)
```bash
chmod +x eye.sh
# Test manuale
./eye.sh
# Automatico ogni 10 minuti
crontab -e
*/10 * * * * /path/to/eye.sh
```

### Windows (eye.ps1)
```powershell
# Test manuale
powershell -ExecutionPolicy Bypass -File eye.ps1
# Automatico: Task Scheduler → ogni 10 minuti → powershell.exe -File C:\path\to\eye.ps1
```

## Come funziona

1. Cattura screenshot del display primario
2. Ridimensiona a 800px (risparmia token Vision)
3. Codifica in base64
4. POST a `/api/perception/eye` con auth
5. Cancella il file temporaneo

Daimon analizza lo screenshot con Claude Haiku Vision e incorpora la descrizione nel suo flusso di pensiero.
