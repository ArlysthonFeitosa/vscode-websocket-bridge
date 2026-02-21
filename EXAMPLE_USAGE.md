# Exemplo de Uso - Terminal Visível com Captura de Saída

## Visão Geral

Agora você pode executar comandos em um terminal **visível** no VS Code e **também receber a saída via WebSocket** em tempo real!

## Como Funciona

Quando você envia um comando com `useVisibleTerminal: true`, acontece:

1. ✅ Um terminal aparece visível no VS Code
2. ✅ O comando é executado nesse terminal
3. ✅ Você vê a saída diretamente no painel do terminal
4. ✅ **E TAMBÉM** recebe a saída via WebSocket em tempo real através de eventos

## Exemplo de Código (JavaScript/Node.js)

```javascript
const WebSocket = require("ws");

const ws = new WebSocket("ws://localhost:8080");

ws.on("open", () => {
    // Autenticar
    ws.send(
        JSON.stringify({
            type: "auth",
            requestId: "1",
            payload: { token: "your-secret-token" },
        }),
    );

    setTimeout(() => {
        // Executar comando em terminal visível
        ws.send(
            JSON.stringify({
                type: "runShellCommand",
                requestId: "2",
                payload: {
                    command: "npm install",
                    cwd: "/path/to/project",
                    useVisibleTerminal: true,
                    terminalName: "My Terminal",
                },
            }),
        );
    }, 1000);
});

ws.on("message", (data) => {
    const message = JSON.parse(data);
    console.log("Received:", message);

    switch (message.type) {
        case "response":
            if (message.success) {
                console.log("✅ Command sent:", message.payload.message);
            }
            break;

        case "terminal.output":
            // Saída em tempo real
            console.log(
                `[${message.payload.terminalName}] ${message.payload.data}`,
            );
            break;

        case "terminal.completed":
            // Comando finalizado
            console.log(`✅ Command completed!`);
            console.log(`Exit Code: ${message.payload.exitCode}`);
            console.log(`STDOUT: ${message.payload.stdout}`);
            console.log(`STDERR: ${message.payload.stderr}`);
            break;
    }
});
```

## Fluxo de Mensagens

### 1. Enviar Comando

```json
{
    "type": "runShellCommand",
    "requestId": "abc-123",
    "payload": {
        "command": "npm install",
        "cwd": "/path/to/project",
        "useVisibleTerminal": true,
        "terminalName": "NPM Install"
    }
}
```

### 2. Resposta Imediata

```json
{
    "type": "response",
    "requestId": "abc-123",
    "success": true,
    "payload": {
        "terminalName": "NPM Install",
        "success": true,
        "message": "Command executing in terminal: NPM Install",
        "note": "Output will be sent via terminal.output events"
    }
}
```

### 3. Eventos de Saída (Em Tempo Real)

```json
{
    "type": "terminal.output",
    "payload": {
        "terminalName": "NPM Install",
        "data": "npm notice created a lockfile as package-lock.json\n",
        "timestamp": 1645564800000
    }
}
```

```json
{
    "type": "terminal.output",
    "payload": {
        "terminalName": "NPM Install",
        "data": "added 42 packages from 35 contributors\n",
        "timestamp": 1645564801000
    }
}
```

### 4. Evento de Conclusão

```json
{
    "type": "terminal.completed",
    "payload": {
        "terminalName": "NPM Install",
        "exitCode": 0,
        "stdout": "npm notice created a lockfile...\nadded 42 packages...\n",
        "stderr": "",
        "timestamp": 1645564802000
    }
}
```

## Reutilizar Terminal

Você pode reutilizar o mesmo terminal para múltiplos comandos:

```javascript
// Primeiro comando
ws.send(
    JSON.stringify({
        type: "runShellCommand",
        requestId: "3",
        payload: {
            command: "mkdir test-folder",
            useVisibleTerminal: true,
            terminalName: "My Terminal",
            reuseTerminal: true,
        },
    }),
);

// Segundo comando no mesmo terminal
setTimeout(() => {
    ws.send(
        JSON.stringify({
            type: "runShellCommand",
            requestId: "4",
            payload: {
                command: "cd test-folder && touch file.txt",
                useVisibleTerminal: true,
                terminalName: "My Terminal",
                reuseTerminal: true,
            },
        }),
    );
}, 2000);
```

## Exemplo Python

```python
import websocket
import json
import threading

def on_message(ws, message):
    msg = json.loads(message)

    if msg["type"] == "terminal.output":
        print(f"[OUTPUT] {msg['payload']['data']}", end='')

    elif msg["type"] == "terminal.completed":
        print(f"\n✅ Completed with exit code: {msg['payload']['exitCode']}")
        print(f"Full STDOUT:\n{msg['payload']['stdout']}")

def on_open(ws):
    # Autenticar
    ws.send(json.dumps({
        "type": "auth",
        "requestId": "1",
        "payload": {"token": "your-token"}
    }))

    # Executar comando
    ws.send(json.dumps({
        "type": "runShellCommand",
        "requestId": "2",
        "payload": {
            "command": "echo 'Hello from Python!'",
            "useVisibleTerminal": True,
            "terminalName": "Python Terminal"
        }
    }))

ws = websocket.WebSocketApp(
    "ws://localhost:8080",
    on_message=on_message,
    on_open=on_open
)

ws.run_forever()
```

## Benefícios

✅ **Visualização**: Veja o terminal no VS Code  
✅ **Captura**: Receba stdout/stderr via WebSocket  
✅ **Tempo Real**: Eventos enviados conforme a saída acontece  
✅ **Histórico Completo**: Evento final contém toda a saída acumulada  
✅ **Múltiplos Comandos**: Reutilize terminais para vários comandos  
✅ **Cores ANSI**: O terminal suporta cores e formatação

## Diferenças entre Modos

### Modo Background (`useVisibleTerminal: false` ou omitido)

- ❌ Terminal NÃO aparece no VS Code
- ✅ Captura stdout/stderr
- ✅ Retorna saída completa na resposta
- ✅ Aguarda comando terminar

### Modo Visível (`useVisibleTerminal: true`)

- ✅ Terminal APARECE no VS Code
- ✅ Captura stdout/stderr
- ✅ Envia saída em tempo real via eventos
- ✅ Terminal persiste após comando
- ✅ Pode reutilizar terminal

## Notas Importantes

1. **Segurança**: Comandos perigosos como `rm -rf /` são bloqueados
2. **Eventos Broadcast**: Todos os clientes autenticados recebem os eventos de terminal
3. **Terminal Ativo**: O terminal permanece aberto após o comando terminar
4. **Cores ANSI**: A saída preserva códigos de cor ANSI do terminal
