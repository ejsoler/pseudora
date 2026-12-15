// Tutorial lessons in English and Spanish. The Spanish text keeps programming terms in English
// (If, While, loop, Declare, Integer…) because those are the words used in the app and in code.
// {{kind}} is replaced by the block's shape, e.g. {{if}}; {{shot:name}} by a picture from public/tutorial/;
// <kbd> marks keys and buttons.

export type TutorialLang = "en" | "es";

export interface Lesson {
  id: string;
  title: Record<TutorialLang, string>;
  body: Record<TutorialLang, string>;
  /** Name of an entry in EXAMPLES that illustrates the lesson. */
  example?: string;
  /** false: the lesson has its own pictures, so the web page does not add the editor screenshot on top. */
  screenshot?: false;
}

/** Pictures used by {{shot:name}} (public/tutorial/name.png): width in CSS pixels (they are 2x) and descriptions. */
export const SHOTS: Record<string, { width: number; alt: Record<TutorialLang, string> }> = {
  "macos-not-opened": {
    width: 280,
    alt: {
      en: "The macOS warning: “Pseudora.app” Not Opened, with the buttons Move to Trash and Done",
      es: "La advertencia de macOS: “Pseudora.app” Not Opened, con los botones Move to Trash y Done",
    },
  },
  "macos-open-anyway": {
    width: 490,
    alt: {
      en: "System Settings, Privacy & Security, Security: “Pseudora.app” was blocked to protect your Mac, with the Open Anyway button",
      es: "System Settings, Privacy & Security, Security: “Pseudora.app” was blocked to protect your Mac, con el botón Open Anyway",
    },
  },
};

export const LESSONS: Lesson[] = [
  {
    id: "welcome",
    title: { en: "Welcome to Pseudora", es: "Bienvenido a Pseudora" },
    body: {
      en: `
<p>Pseudora lets you write programs by drawing <b>flowcharts</b>. Each block is one instruction, and the arrows show the order in which they run. When you are ready, Pseudora shows the same program in 37 programming languages.</p>
<h4>The window</h4>
<ul>
  <li><b>Toolbar</b> (top): open and save, run your program, zoom, export, and change the layout.</li>
  <li><b>Flowchart</b> (center): your program. It always starts at <b>Main</b> and finishes at <b>End</b>.</li>
  <li><b>Panels</b> (right): the <b>Console</b> shows what your program writes and lets you type answers; <b>Variables</b> shows the values while it runs.</li>
</ul>
<p>Use <kbd>Next</kbd> to follow the lessons in order, or pick any lesson from the list. Most lessons have an <b>example</b> you can open and run.</p>`,
      es: `
<p>Pseudora te permite escribir programas dibujando <b>flowcharts</b> (diagramas de flujo). Cada bloque es una instrucción y las flechas muestran el orden en que se ejecutan. Cuando quieras, Pseudora te muestra el mismo programa en 37 lenguajes de programación.</p>
<h4>La ventana</h4>
<ul>
  <li><b>Barra de herramientas</b> (arriba): abrir y guardar, ejecutar el programa con <b>Run</b>, zoom, exportar y cambiar el <b>Layout</b>.</li>
  <li><b>Flowchart</b> (centro): tu programa. Siempre empieza en <b>Main</b> y termina en <b>End</b>.</li>
  <li><b>Paneles</b> (derecha): la <b>Console</b> muestra lo que escribe tu programa y te deja escribir respuestas; <b>Variables</b> muestra los valores mientras se ejecuta.</li>
</ul>
<p>Usa <kbd>Siguiente</kbd> para seguir las lecciones en orden, o elige cualquiera de la lista. Casi todas tienen un <b>ejemplo</b> que puedes abrir y ejecutar.</p>`,
    },
  },
  {
    id: "first",
    title: { en: "Your first program", es: "Tu primer programa" },
    example: "Hello",
    body: {
      en: `
<p>Let's make the computer say hello.</p>
<ol>
  <li>Move the mouse over the arrow between <b>Main</b> and <b>End</b>. A <b>+</b> appears. Click it.</li>
  <li>Choose {{output}} <b>Output</b>.</li>
  <li>In <b>Expression</b> type <code>"Hello, world!"</code> (with the quotes) and press <kbd>OK</kbd>.</li>
  <li>Press <kbd>Run</kbd> (or <kbd>F5</kbd>). The text appears in the <b>Console</b>.</li>
</ol>
<p>Text always goes between quotes: <code>"like this"</code>. Without quotes, Pseudora thinks it is the name of a variable.</p>
<h4>Editing blocks</h4>
<ul>
  <li><b>Double-click</b> a block to change it.</li>
  <li><b>Drag</b> a block onto another arrow to move it. Hold <kbd>Alt</kbd> to copy it instead.</li>
  <li>Select a block and press <kbd>Delete</kbd> to remove it. <kbd>Ctrl+Z</kbd> undoes any change.</li>
  <li><b>Right-click</b> a block for Cut, Copy, Duplicate and Delete.</li>
</ul>`,
      es: `
<p>Hagamos que la computadora salude.</p>
<ol>
  <li>Pasa el mouse sobre la flecha entre <b>Main</b> y <b>End</b>. Aparece un <b>+</b>. Haz clic.</li>
  <li>Elige {{output}} <b>Output</b>.</li>
  <li>En <b>Expression</b> escribe <code>"Hello, world!"</code> (con las comillas) y presiona <kbd>OK</kbd>.</li>
  <li>Presiona <kbd>Run</kbd> (o <kbd>F5</kbd>). El texto aparece en la <b>Console</b>.</li>
</ol>
<p>El texto siempre va entre comillas: <code>"así"</code>. Sin comillas, Pseudora cree que es el nombre de una variable.</p>
<h4>Editar bloques</h4>
<ul>
  <li>Haz <b>doble clic</b> en un bloque para cambiarlo.</li>
  <li><b>Arrastra</b> un bloque sobre otra flecha para moverlo. Mantén <kbd>Alt</kbd> para copiarlo.</li>
  <li>Selecciona un bloque y presiona <kbd>Delete</kbd> para borrarlo. <kbd>Ctrl+Z</kbd> deshace cualquier cambio.</li>
  <li>Haz <b>clic derecho</b> en un bloque para Cut, Copy, Duplicate y Delete.</li>
</ul>`,
    },
  },
  {
    id: "variables",
    title: { en: "Variables", es: "Variables" },
    example: "Area of a rectangle",
    body: {
      en: `
<p>A <b>variable</b> is a named box that stores a value. Before using one, create it with a {{declare}} <b>Declare</b> block and choose its type:</p>
<table>
  <tr><td><b>Integer</b></td><td>whole numbers</td><td><code>7</code>, <code>-3</code></td></tr>
  <tr><td><b>Real</b></td><td>numbers with decimals</td><td><code>3.14</code></td></tr>
  <tr><td><b>String</b></td><td>text</td><td><code>"Ana"</code></td></tr>
  <tr><td><b>Boolean</b></td><td>true or false</td><td><code>true</code></td></tr>
</table>
<p>Then use an {{assign}} <b>Assign</b> block to give it a value: <code>area = width * height</code>. The right side is calculated first and the result is stored in the variable on the left.</p>
<p>Names use letters, digits and <code>_</code>, and cannot start with a digit. You can declare several at once: <code>width, height, area</code>.</p>
<p><b>Careful:</b> dividing two Integers gives an Integer: <code>7 / 2</code> is <code>3</code>. Use <code>7.0 / 2</code> to get <code>3.5</code>.</p>
<p><b>Decimal places:</b> use <b>Decimals</b> at the top of the Console to choose how many decimals Real values show (for example <code>2</code> shows <code>11.67</code>). <b>Auto</b> shows them as they are. The setting is saved with your program.</p>`,
      es: `
<p>Una <b>variable</b> es una caja con nombre que guarda un valor. Antes de usarla, créala con un bloque {{declare}} <b>Declare</b> y elige su tipo:</p>
<table>
  <tr><td><b>Integer</b></td><td>números enteros</td><td><code>7</code>, <code>-3</code></td></tr>
  <tr><td><b>Real</b></td><td>números con decimales</td><td><code>3.14</code></td></tr>
  <tr><td><b>String</b></td><td>texto</td><td><code>"Ana"</code></td></tr>
  <tr><td><b>Boolean</b></td><td>verdadero o falso</td><td><code>true</code></td></tr>
</table>
<p>Después usa un bloque {{assign}} <b>Assign</b> para darle un valor: <code>area = width * height</code>. Primero se calcula el lado derecho y el resultado se guarda en la variable de la izquierda.</p>
<p>Los nombres usan letras, dígitos y <code>_</code>, y no pueden empezar con un dígito. Puedes declarar varias a la vez: <code>width, height, area</code>.</p>
<p><b>Cuidado:</b> dividir dos Integer da un Integer: <code>7 / 2</code> es <code>3</code>. Usa <code>7.0 / 2</code> para obtener <code>3.5</code>.</p>
<p><b>Posiciones decimales:</b> usa <b>Decimals</b> arriba de la Console para elegir cuántos decimales muestran los valores Real (por ejemplo, <code>2</code> muestra <code>11.67</code>). <b>Auto</b> los muestra tal como son. El ajuste se guarda con tu programa.</p>`,
    },
  },
  {
    id: "io",
    title: { en: "Input and Output", es: "Input y Output" },
    example: "Hello",
    body: {
      en: `
<p>{{output}} <b>Output</b> writes a value in the Console. Join texts and values with <code>&amp;</code>:</p>
<pre>"You are " &amp; age &amp; " years old"</pre>
<p>Untick <b>Start a new line</b> to keep writing on the same line.</p>
<p>{{input}} <b>Input</b> waits for the user to type a value and stores it in a variable. When the program reaches it, a box appears under the Console: type the value and press <kbd>Enter</kbd>. If the value doesn't match the variable's type (for example, letters for an Integer), Pseudora asks again.</p>
<p><b>Prompt:</b> fill in the Input's <b>Prompt</b> to show a question first, for example <code>"Enter your age: "</code>. The user types the answer on the same line. Like Output, it can join texts and values: <code>"Grade " &amp; i &amp; ": "</code>.</p>
<p><b>Declare:</b> an Input needs its variable to exist. In the Input box, tick <b>Declare this variable</b> and choose its <b>Type</b>: Pseudora adds the {{declare}} <b>Declare</b> block right above the Input for you. It is ticked automatically when the variable is new.</p>`,
      es: `
<p>{{output}} <b>Output</b> escribe un valor en la Console. Une textos y valores con <code>&amp;</code>:</p>
<pre>"You are " &amp; age &amp; " years old"</pre>
<p>Desmarca <b>Start a new line</b> para seguir escribiendo en la misma línea.</p>
<p>{{input}} <b>Input</b> espera a que el usuario escriba un valor y lo guarda en una variable. Cuando el programa llega ahí, aparece un cuadro debajo de la Console: escribe el valor y presiona <kbd>Enter</kbd>. Si el valor no coincide con el tipo de la variable (por ejemplo, letras para un Integer), Pseudora lo vuelve a pedir.</p>
<p><b>Prompt:</b> llena el campo <b>Prompt</b> del Input para mostrar una pregunta primero, por ejemplo <code>"Entre su edad: "</code>. El usuario escribe la respuesta en la misma línea. Igual que en Output, puedes unir textos y valores: <code>"Nota " &amp; i &amp; ": "</code>.</p>
<p><b>Declare:</b> un Input necesita que su variable exista. En el cuadro del Input, marca <b>Declare this variable</b> y elige su <b>Type</b>: Pseudora agrega el bloque {{declare}} <b>Declare</b> justo encima del Input. Se marca solo cuando la variable es nueva.</p>`,
    },
  },
  {
    id: "if",
    title: { en: "Decisions with If", es: "Decisiones con If" },
    example: "Even or odd",
    body: {
      en: `
<p>An {{if}} <b>If</b> block asks a question (the <b>condition</b>). If it is true, the program follows the <b>True</b> branch (right); otherwise it follows the <b>False</b> branch (left). Either branch can be empty.</p>
<h4>Comparisons</h4>
<table>
  <tr><td><code>=</code> or <code>==</code></td><td>equal</td><td><code>!=</code> or <code>&lt;&gt;</code></td><td>not equal</td></tr>
  <tr><td><code>&lt;</code> <code>&lt;=</code></td><td>less (or equal)</td><td><code>&gt;</code> <code>&gt;=</code></td><td>greater (or equal)</td></tr>
</table>
<h4>Combining conditions</h4>
<ul>
  <li><code>age &gt;= 13 and age &lt;= 19</code>: both must be true.</li>
  <li><code>day = "Sat" or day = "Sun"</code>: at least one must be true.</li>
  <li><code>not finished</code>: the opposite.</li>
</ul>
<p>To choose among more than two options, put an If inside another If's False branch.</p>`,
      es: `
<p>Un bloque {{if}} <b>If</b> hace una pregunta (la <b>condition</b>). Si es verdadera, el programa sigue la rama <b>True</b> (derecha); si no, sigue la rama <b>False</b> (izquierda). Cualquiera de las dos puede quedar vacía.</p>
<h4>Comparaciones</h4>
<table>
  <tr><td><code>=</code> o <code>==</code></td><td>igual</td><td><code>!=</code> o <code>&lt;&gt;</code></td><td>distinto</td></tr>
  <tr><td><code>&lt;</code> <code>&lt;=</code></td><td>menor (o igual)</td><td><code>&gt;</code> <code>&gt;=</code></td><td>mayor (o igual)</td></tr>
</table>
<h4>Combinar condiciones</h4>
<ul>
  <li><code>age &gt;= 13 and age &lt;= 19</code>: las dos deben ser verdaderas.</li>
  <li><code>day = "Sat" or day = "Sun"</code>: al menos una debe ser verdadera.</li>
  <li><code>not finished</code>: lo contrario.</li>
</ul>
<p>Para elegir entre más de dos opciones, pon un If dentro de la rama False de otro If.</p>`,
    },
  },
  {
    id: "loops",
    title: { en: "Loops: While, For and Do", es: "Loops: While, For y Do" },
    example: "Loops",
    body: {
      en: `
<p>A <b>loop</b> repeats the blocks inside it. There are three kinds:</p>
<ul>
  <li>{{while}} <b>While</b>: checks the condition <i>before</i> each pass. If it is false at the start, the body never runs.</li>
  <li>{{for}} <b>For</b>: counts a variable from a start value to an end value (both included). Use it when you know how many times to repeat. You can choose the <b>Step</b> and count <b>Decreasing</b>.</li>
  <li>{{do}} <b>Do</b>: runs the body first and checks the condition <i>after</i>, so the body always runs at least once. Good for asking again until the answer is valid.</li>
</ul>
<p>The loop continues while the condition is <b>true</b>. Make sure something inside the loop eventually makes it false, or the program never ends (an <b>infinite loop</b>). If that happens, press <kbd>Stop</kbd>.</p>`,
      es: `
<p>Un <b>loop</b> repite los bloques que tiene dentro. Hay tres tipos:</p>
<ul>
  <li>{{while}} <b>While</b>: revisa la condition <i>antes</i> de cada vuelta. Si es falsa desde el principio, el cuerpo nunca se ejecuta.</li>
  <li>{{for}} <b>For</b>: cuenta una variable desde un valor inicial hasta uno final (ambos incluidos). Úsalo cuando sabes cuántas veces repetir. Puedes elegir el <b>Step</b> y contar en modo <b>Decreasing</b>.</li>
  <li>{{do}} <b>Do</b>: ejecuta el cuerpo primero y revisa la condition <i>después</i>, así que el cuerpo siempre se ejecuta al menos una vez. Sirve para volver a preguntar hasta que la respuesta sea válida.</li>
</ul>
<p>El loop continúa mientras la condition sea <b>true</b>. Asegúrate de que algo dentro del loop la vuelva falsa en algún momento; si no, el programa nunca termina (un <b>infinite loop</b>). Si pasa, presiona <kbd>Stop</kbd>.</p>`,
    },
  },
  {
    id: "debug",
    title: { en: "Running step by step", es: "Ejecutar paso a paso" },
    example: "Guess the number",
    body: {
      en: `
<p>Watching a program run is the best way to understand it (and to find mistakes).</p>
<ul>
  <li><kbd>Step</kbd> (<kbd>F10</kbd>) runs one block at a time. The highlighted block is the <b>next</b> one to run.</li>
  <li>The <b>Speed</b> slider controls how fast <kbd>Run</kbd> goes. Slow speeds let you follow every block.</li>
  <li>The <b>Variables</b> panel shows every value as it changes, and which function is running.</li>
  <li><kbd>Pause</kbd> stops for a moment; <kbd>Run</kbd> or <kbd>Step</kbd> continue.</li>
  <li>A {{breakpoint}} <b>Breakpoint</b> block pauses the program when it gets there, so you can run at full speed up to the part that interests you.</li>
</ul>
<p>If something goes wrong, the program stops, the block that failed turns <b>red</b> and the Console explains the problem, for example <i>"Variable 'x' has not been declared"</i>.</p>`,
      es: `
<p>Ver cómo se ejecuta un programa es la mejor forma de entenderlo (y de encontrar errores).</p>
<ul>
  <li><kbd>Step</kbd> (<kbd>F10</kbd>) ejecuta un bloque a la vez. El bloque resaltado es el <b>siguiente</b> que se va a ejecutar.</li>
  <li>El control <b>Speed</b> regula qué tan rápido va <kbd>Run</kbd>. Con velocidades lentas puedes seguir cada bloque.</li>
  <li>El panel <b>Variables</b> muestra cada valor mientras cambia, y qué function se está ejecutando.</li>
  <li><kbd>Pause</kbd> detiene un momento; <kbd>Run</kbd> o <kbd>Step</kbd> continúan.</li>
  <li>Un bloque {{breakpoint}} <b>Breakpoint</b> pausa el programa al llegar ahí, para que puedas ir a toda velocidad hasta la parte que te interesa.</li>
</ul>
<p>Si algo sale mal, el programa se detiene, el bloque que falló se pone <b>rojo</b> y la Console explica el problema, por ejemplo <i>"Variable 'x' has not been declared"</i>.</p>`,
    },
  },
  {
    id: "functions",
    title: { en: "Functions", es: "Functions" },
    example: "Factorial (recursion)",
    body: {
      en: `
<p>A <b>function</b> is a small program with its own flowchart that you can use many times. Create one with the <kbd>+ Function</kbd> tab above the chart.</p>
<ul>
  <li><b>Parameters</b> are the values the function receives, for example <code>Integer n</code>.</li>
  <li>A function can <b>return</b> a value: choose the <b>Return type</b> and the variable whose value is returned. Declare that variable inside the function.</li>
</ul>
<p>How to use it:</p>
<ul>
  <li>If it returns a value, use it inside any expression: <code>total = Square(5) + 1</code>.</li>
  <li>If it doesn't, run it with a {{call}} <b>Call</b> block: <code>ShowMenu()</code>.</li>
</ul>
<p>Each function has its own variables. A function can even call itself (<b>recursion</b>), like the factorial example. Double-click a tab to edit the function's name and parameters.</p>`,
      es: `
<p>Una <b>function</b> es un pequeño programa con su propio flowchart que puedes usar muchas veces. Créala con la pestaña <kbd>+ Function</kbd> sobre el diagrama.</p>
<ul>
  <li>Los <b>parameters</b> son los valores que recibe la function, por ejemplo <code>Integer n</code>.</li>
  <li>Una function puede <b>return</b> (devolver) un valor: elige el <b>Return type</b> y la variable cuyo valor se devuelve. Declara esa variable dentro de la function.</li>
</ul>
<p>Cómo usarla:</p>
<ul>
  <li>Si devuelve un valor, úsala dentro de cualquier expresión: <code>total = Square(5) + 1</code>.</li>
  <li>Si no devuelve nada, ejecútala con un bloque {{call}} <b>Call</b>: <code>ShowMenu()</code>.</li>
</ul>
<p>Cada function tiene sus propias variables. Una function incluso puede llamarse a sí misma (<b>recursion</b>), como en el ejemplo del factorial. Haz doble clic en una pestaña para editar el nombre y los parameters.</p>`,
    },
  },
  {
    id: "arrays",
    title: { en: "Arrays", es: "Arrays" },
    example: "Average of an array",
    body: {
      en: `
<p>An <b>array</b> stores many values of the same type under one name. In a {{declare}} <b>Declare</b> block, tick <b>Array</b> and give the <b>size</b>:</p>
<pre>Integer Array scores[5]</pre>
<p>Each element has a position called an <b>index</b>, starting at <b>0</b>: <code>scores[0]</code> is the first one and <code>scores[4]</code> the last. Using an index outside the array stops the program with an error.</p>
<p>Arrays and For loops work great together:</p>
<pre>For i = 0 to Size(scores) - 1
    scores[i] = i * 10</pre>
<p>When you pass an array to a function, the function works on the <b>same</b> array, so its changes are kept.</p>`,
      es: `
<p>Un <b>array</b> guarda muchos valores del mismo tipo bajo un solo nombre. En un bloque {{declare}} <b>Declare</b>, marca <b>Array</b> e indica el <b>size</b> (tamaño):</p>
<pre>Integer Array scores[5]</pre>
<p>Cada elemento tiene una posición llamada <b>index</b>, que empieza en <b>0</b>: <code>scores[0]</code> es el primero y <code>scores[4]</code> el último. Usar un index fuera del array detiene el programa con un error.</p>
<p>Los arrays y los loops For funcionan muy bien juntos:</p>
<pre>For i = 0 to Size(scores) - 1
    scores[i] = i * 10</pre>
<p>Cuando pasas un array a una function, la function trabaja sobre el <b>mismo</b> array, así que sus cambios se conservan.</p>`,
    },
  },
  {
    id: "turtle",
    title: { en: "Drawing with Turtle Graphics", es: "Dibujar con Turtle Graphics" },
    example: "Turtle star",
    body: {
      en: `
<p>Imagine a turtle holding a pen. You give it orders and it draws as it moves. The drawing appears in the <b>Graphics</b> panel.</p>
<ul>
  <li>{{forward}} <b>Forward</b>: moves ahead a distance, for example <code>100</code>.</li>
  <li>{{turn}} <b>Turn</b>: rotates right or left a number of degrees (<code>90</code> is a corner).</li>
  <li>{{pen}} <b>Pen</b>: <b>Up</b> moves without drawing, <b>Down</b> draws. Also sets the color and width.</li>
  <li>{{home}} <b>Home</b>: back to the center, facing up.</li>
  <li>{{clear}} <b>Clear</b>: erases the drawing.</li>
</ul>
<p>The canvas is 400 × 400 with (0, 0) in the center. Try a square: a For loop that repeats 4 times <code>Forward 100</code> and <code>Turn right 90</code>.</p>`,
      es: `
<p>Imagina una tortuga que sostiene un lápiz. Le das órdenes y dibuja mientras se mueve. El dibujo aparece en el panel <b>Graphics</b>.</p>
<ul>
  <li>{{forward}} <b>Forward</b>: avanza una distancia, por ejemplo <code>100</code>.</li>
  <li>{{turn}} <b>Turn</b>: gira a la derecha o a la izquierda unos grados (<code>90</code> es una esquina).</li>
  <li>{{pen}} <b>Pen</b>: <b>Up</b> se mueve sin dibujar, <b>Down</b> dibuja. También elige el color y el grosor.</li>
  <li>{{home}} <b>Home</b>: vuelve al centro, mirando hacia arriba.</li>
  <li>{{clear}} <b>Clear</b>: borra el dibujo.</li>
</ul>
<p>El lienzo mide 400 × 400 con (0, 0) en el centro. Prueba un cuadrado: un loop For que repite 4 veces <code>Forward 100</code> y <code>Turn right 90</code>.</p>`,
    },
  },
  {
    id: "files",
    title: { en: "Reading and writing files", es: "Leer y escribir archivos" },
    example: "Save and read a file",
    body: {
      en: `
<p>Programs can save data in text files and read it back later, one line at a time.</p>
<ol>
  <li>{{open}} <b>Open</b> a file by name, for example <code>"scores.txt"</code>, in mode <b>Read</b>, <b>Write</b> (replaces the file) or <b>Append</b> (adds to the end).</li>
  <li>{{write}} <b>Write</b> adds a line; {{read}} <b>Read</b> reads the next line into a variable.</li>
  <li>{{close}} <b>Close</b> the file when you are done.</li>
</ol>
<p>To read a whole file, loop with <code>While not EndOfFile()</code>.</p>
<p>A name without a folder is looked up next to your saved flowchart (or in Documents if you haven't saved it yet). Only one file can be open at a time.</p>`,
      es: `
<p>Los programas pueden guardar datos en archivos de texto y leerlos después, una línea a la vez.</p>
<ol>
  <li>{{open}} <b>Open</b> abre un archivo por nombre, por ejemplo <code>"scores.txt"</code>, en modo <b>Read</b>, <b>Write</b> (reemplaza el archivo) o <b>Append</b> (agrega al final).</li>
  <li>{{write}} <b>Write</b> agrega una línea; {{read}} <b>Read</b> lee la siguiente línea en una variable.</li>
  <li>{{close}} <b>Close</b> cierra el archivo cuando terminas.</li>
</ol>
<p>Para leer un archivo completo, usa un loop con <code>While not EndOfFile()</code>.</p>
<p>Un nombre sin carpeta se busca junto a tu flowchart guardado (o en Documentos si todavía no lo guardaste). Solo puede haber un archivo abierto a la vez.</p>`,
    },
  },
  {
    id: "code",
    title: { en: "From flowchart to code", es: "Del flowchart al código" },
    body: {
      en: `
<p>Every flowchart is a real program. Press <kbd>Source Code</kbd> (<kbd>Ctrl+E</kbd>) to see it in a separate window, or choose a <kbd>Layout</kbd> with a <b>Code</b> panel to see it next to the chart.</p>
<ul>
  <li>Click the language button to choose among <b>37 languages</b>: Python, JavaScript, Java, C, C++, C#, COBOL, Go, Rust, Swift, Pascal… and pseudocode.</li>
  <li>The code updates as you edit the flowchart. Compare the blocks with the lines of code to learn how each language writes the same idea.</li>
  <li><kbd>Copy</kbd> or <kbd>Save as file</kbd> to keep working on the code in your editor.</li>
</ul>
<p>Some languages cannot do everything (for example, Bash only uses whole numbers). When that happens, the code includes a comment explaining it.</p>`,
      es: `
<p>Cada flowchart es un programa de verdad. Presiona <kbd>Source Code</kbd> (<kbd>Ctrl+E</kbd>) para verlo en una ventana aparte, o elige un <kbd>Layout</kbd> con panel <b>Code</b> para verlo junto al diagrama.</p>
<ul>
  <li>Haz clic en el botón del lenguaje para elegir entre <b>37 lenguajes</b>: Python, JavaScript, Java, C, C++, C#, COBOL, Go, Rust, Swift, Pascal… y pseudocódigo.</li>
  <li>El código se actualiza mientras editas el flowchart. Compara los bloques con las líneas de código para aprender cómo cada lenguaje escribe la misma idea.</li>
  <li>Usa <kbd>Copy</kbd> o <kbd>Save as file</kbd> para seguir trabajando el código en tu editor.</li>
</ul>
<p>Algunos lenguajes no pueden hacerlo todo (por ejemplo, Bash solo usa números enteros). Cuando pasa, el código incluye un comentario que lo explica.</p>`,
    },
  },
  {
    id: "save",
    title: { en: "Save, export and customize", es: "Guardar, exportar y personalizar" },
    body: {
      en: `
<ul>
  <li><kbd>Save</kbd> (<kbd>Ctrl+S</kbd>) stores your flowchart as a <code>.pseudora</code> file; <kbd>Open</kbd> (<kbd>Ctrl+O</kbd>) loads it again.</li>
  <li><kbd>Open</kbd> also reads <b>Flowgorithm</b> programs (<code>.fprg</code>), and the menu next to <kbd>Save</kbd> can save in that format, so you can share programs with Flowgorithm users.</li>
  <li><kbd>Open</kbd> reads <b>RAPTOR</b> flowcharts (<code>.rap</code>, the current and the older file format) and the menu can <b>Save as RAPTOR (.rap)</b>. RAPTOR has no variable types and no Declare blocks, so Pseudora guesses the types when it opens a file and turns Declare blocks into assignments when it saves. A notice after opening or saving lists what could not be converted.</li>
  <li><kbd>Copy Image</kbd> puts the flowchart in the clipboard, ready to paste into a document. <kbd>Export Image</kbd> saves a PNG and <kbd>Export SVG</kbd> a vector file that stays sharp at any size.</li>
  <li><kbd>Colors</kbd> changes the color of each kind of block (try <b>Monochrome</b> for printing).</li>
  <li>The theme button switches between <b>System</b>, <b>Light</b> and <b>Dark</b>.</li>
  <li><kbd>Layout</kbd> chooses which panels appear next to the chart.</li>
</ul>
<h4>Useful shortcuts</h4>
<table>
  <tr><td><kbd>F5</kbd></td><td>Run</td><td><kbd>F10</kbd></td><td>Step</td></tr>
  <tr><td><kbd>Shift+F5</kbd></td><td>Stop</td><td><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Y</kbd></td><td>Undo / Redo</td></tr>
  <tr><td><kbd>Enter</kbd></td><td>Edit selected block</td><td><kbd>Ctrl+D</kbd></td><td>Duplicate</td></tr>
  <tr><td><kbd>Ctrl</kbd> + wheel</td><td>Zoom</td><td><kbd>Ctrl+E</kbd></td><td>Source Code</td></tr>
</table>
<p>On a Mac, use <kbd>⌘</kbd> instead of <kbd>Ctrl</kbd>.</p>`,
      es: `
<ul>
  <li><kbd>Save</kbd> (<kbd>Ctrl+S</kbd>) guarda tu flowchart como archivo <code>.pseudora</code>; <kbd>Open</kbd> (<kbd>Ctrl+O</kbd>) lo vuelve a cargar.</li>
  <li><kbd>Open</kbd> también lee programas de <b>Flowgorithm</b> (<code>.fprg</code>), y el menú junto a <kbd>Save</kbd> puede guardar en ese formato, para compartir programas con quienes usan Flowgorithm.</li>
  <li><kbd>Open</kbd> lee flowcharts de <b>RAPTOR</b> (<code>.rap</code>, tanto el formato actual como el anterior) y el menú puede <b>Save as RAPTOR (.rap)</b>. RAPTOR no tiene tipos de variables ni bloques Declare: Pseudora adivina los tipos al abrir un archivo y convierte los Declare en asignaciones al guardar. Un aviso después de abrir o guardar indica lo que no se pudo convertir.</li>
  <li><kbd>Copy Image</kbd> pone el flowchart en el portapapeles, listo para pegar en un documento. <kbd>Export Image</kbd> guarda un PNG y <kbd>Export SVG</kbd> un archivo vectorial que se ve nítido a cualquier tamaño.</li>
  <li><kbd>Colors</kbd> cambia el color de cada tipo de bloque (prueba <b>Monochrome</b> para imprimir).</li>
  <li>El botón de tema alterna entre <b>System</b>, <b>Light</b> y <b>Dark</b>.</li>
  <li><kbd>Layout</kbd> elige qué paneles aparecen junto al diagrama.</li>
</ul>
<h4>Atajos útiles</h4>
<table>
  <tr><td><kbd>F5</kbd></td><td>Run</td><td><kbd>F10</kbd></td><td>Step</td></tr>
  <tr><td><kbd>Shift+F5</kbd></td><td>Stop</td><td><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Y</kbd></td><td>Undo / Redo</td></tr>
  <tr><td><kbd>Enter</kbd></td><td>Editar el bloque seleccionado</td><td><kbd>Ctrl+D</kbd></td><td>Duplicate</td></tr>
  <tr><td><kbd>Ctrl</kbd> + rueda</td><td>Zoom</td><td><kbd>Ctrl+E</kbd></td><td>Source Code</td></tr>
</table>
<p>En Mac, usa <kbd>⌘</kbd> en lugar de <kbd>Ctrl</kbd>.</p>`,
    },
  },
  {
    id: "reference",
    title: { en: "Reference: operators and functions", es: "Referencia: operadores y functions" },
    body: {
      en: `
<h4>Operators</h4>
<table>
  <tr><td><code>+ - * /</code></td><td>arithmetic (Integer / Integer drops the decimals)</td></tr>
  <tr><td><code>%</code> or <code>mod</code></td><td>remainder of a division: <code>7 % 3</code> is <code>1</code></td></tr>
  <tr><td><code>^</code></td><td>power: <code>2 ^ 10</code> is <code>1024</code></td></tr>
  <tr><td><code>&amp;</code></td><td>joins text</td></tr>
  <tr><td><code>and or not</code></td><td>logic (also <code>&amp;&amp; || !</code>)</td></tr>
</table>
<h4>Built-in functions</h4>
<table>
  <tr><td><code>Abs(x)</code> <code>Sqrt(x)</code> <code>Int(x)</code> <code>Sgn(x)</code></td><td>absolute value, square root, whole part, sign</td></tr>
  <tr><td><code>Sin</code> <code>Cos</code> <code>Tan</code> <code>Arcsin</code> <code>Arccos</code> <code>Arctan</code></td><td>trigonometry, in radians (<code>Pi</code> is 3.14159…)</td></tr>
  <tr><td><code>Log(x)</code> <code>Log10(x)</code></td><td>natural and base-10 logarithm</td></tr>
  <tr><td><code>Random(n)</code></td><td>random Integer from 0 to n − 1</td></tr>
  <tr><td><code>Len(s)</code> <code>Char(s, i)</code></td><td>length of a text, character at position i (from 0)</td></tr>
  <tr><td><code>ToInteger</code> <code>ToReal</code> <code>ToString</code></td><td>convert between types</td></tr>
  <tr><td><code>ToChar(n)</code> <code>ToCode(s)</code></td><td>character ↔ character code</td></tr>
  <tr><td><code>ToFixed(x, d)</code></td><td>a Real as text with d decimals</td></tr>
  <tr><td><code>Size(a)</code></td><td>number of elements of an array</td></tr>
  <tr><td><code>EndOfFile()</code></td><td>true when the open file has no more lines</td></tr>
</table>`,
      es: `
<h4>Operadores</h4>
<table>
  <tr><td><code>+ - * /</code></td><td>aritmética (Integer / Integer descarta los decimales)</td></tr>
  <tr><td><code>%</code> o <code>mod</code></td><td>resto de una división: <code>7 % 3</code> es <code>1</code></td></tr>
  <tr><td><code>^</code></td><td>potencia: <code>2 ^ 10</code> es <code>1024</code></td></tr>
  <tr><td><code>&amp;</code></td><td>une texto</td></tr>
  <tr><td><code>and or not</code></td><td>lógica (también <code>&amp;&amp; || !</code>)</td></tr>
</table>
<h4>Functions incluidas</h4>
<table>
  <tr><td><code>Abs(x)</code> <code>Sqrt(x)</code> <code>Int(x)</code> <code>Sgn(x)</code></td><td>valor absoluto, raíz cuadrada, parte entera, signo</td></tr>
  <tr><td><code>Sin</code> <code>Cos</code> <code>Tan</code> <code>Arcsin</code> <code>Arccos</code> <code>Arctan</code></td><td>trigonometría, en radianes (<code>Pi</code> es 3.14159…)</td></tr>
  <tr><td><code>Log(x)</code> <code>Log10(x)</code></td><td>logaritmo natural y en base 10</td></tr>
  <tr><td><code>Random(n)</code></td><td>Integer al azar de 0 a n − 1</td></tr>
  <tr><td><code>Len(s)</code> <code>Char(s, i)</code></td><td>largo de un texto, carácter en la posición i (desde 0)</td></tr>
  <tr><td><code>ToInteger</code> <code>ToReal</code> <code>ToString</code></td><td>convierten entre tipos</td></tr>
  <tr><td><code>ToChar(n)</code> <code>ToCode(s)</code></td><td>carácter ↔ código del carácter</td></tr>
  <tr><td><code>ToFixed(x, d)</code></td><td>un Real como texto con d decimales</td></tr>
  <tr><td><code>Size(a)</code></td><td>cantidad de elementos de un array</td></tr>
  <tr><td><code>EndOfFile()</code></td><td>true cuando el archivo abierto no tiene más líneas</td></tr>
</table>`,
    },
  },
  {
    id: "install",
    title: { en: "Installing and opening Pseudora", es: "Instalar y abrir Pseudora" },
    screenshot: false,
    body: {
      en: `
<p>Pseudora is free and open source, but its installers are not signed by Apple or Microsoft (signing costs money every year). So your computer shows a warning the first time you open it. The app is safe if you downloaded it from the <a href="https://github.com/ejsoler/pseudora/releases/latest">official release page</a>. This is how to allow it. On a Mac you repeat these steps for every new version you install.</p>
<h4>On a Mac</h4>
<ol>
  <li>Open the downloaded <code>.dmg</code> and drag <b>Pseudora</b> onto <b>Applications</b>.</li>
  <li>Open Pseudora from Applications. macOS says <b>“Pseudora.app” Not Opened</b>. Click <b>Done</b> (not <b>Move to Trash</b>).
    {{shot:macos-not-opened}}</li>
  <li>Open <b>System Settings → Privacy &amp; Security</b> and scroll down to <b>Security</b>. Next to <i>“Pseudora.app” was blocked to protect your Mac</i>, click <b>Open Anyway</b>.
    {{shot:macos-open-anyway}}</li>
  <li>macOS asks for your password or Touch ID, and may ask you to confirm once more. Then Pseudora opens, and from then on it opens normally.</li>
</ol>
<p>Right-click → <b>Open</b> used to work for this, but macOS 15 (Sequoia) and later no longer allow it. Use <b>Open Anyway</b> as shown above.</p>
<h4>On Windows</h4>
<ol>
  <li>Run the setup file you downloaded. Windows may show <b>Windows protected your PC</b>.</li>
  <li>Click <b>More info</b>, then <b>Run anyway</b>.</li>
</ol>
<h4>On Linux</h4>
<ul>
  <li><b>.AppImage</b>: make it executable (right-click → Properties → allow executing, or <code>chmod +x Pseudora_*.AppImage</code>) and run it.</li>
  <li><b>.deb</b> or <b>.rpm</b>: open it with your software installer, or on Debian and Ubuntu run <code>sudo apt install ./Pseudora_*.deb</code>.</li>
</ul>
<p>When a new version is out, the <b>Updates</b> window downloads the installer for you. Opening it brings you back to these steps.</p>`,
      es: `
<p>Pseudora es gratis y de código abierto, pero sus instaladores no están firmados por Apple ni por Microsoft (firmar cuesta dinero cada año). Por eso tu computadora muestra una advertencia la primera vez que lo abres. La app es segura si la descargaste de la <a href="https://github.com/ejsoler/pseudora/releases/latest">página oficial de versiones</a>. Así se permite. En una Mac repites estos pasos con cada versión nueva que instales.</p>
<h4>En una Mac</h4>
<ol>
  <li>Abre el <code>.dmg</code> descargado y arrastra <b>Pseudora</b> a <b>Applications</b>.</li>
  <li>Abre Pseudora desde Applications. macOS dice <b>“Pseudora.app” Not Opened</b>. Haz clic en <b>Done</b> (no en <b>Move to Trash</b>).
    {{shot:macos-not-opened}}</li>
  <li>Abre <b>System Settings → Privacy &amp; Security</b> y baja hasta <b>Security</b>. Junto a <i>“Pseudora.app” was blocked to protect your Mac</i>, haz clic en <b>Open Anyway</b>.
    {{shot:macos-open-anyway}}</li>
  <li>macOS te pide tu contraseña o Touch ID, y puede pedirte confirmar una vez más. Luego Pseudora se abre, y desde ese momento se abre normalmente.</li>
</ol>
<p>Si tu Mac está en español, esos nombres aparecen traducidos, en el mismo orden. Antes funcionaba clic derecho → <b>Open</b>, pero macOS 15 (Sequoia) y posteriores ya no lo permiten. Usa <b>Open Anyway</b> como se ve arriba.</p>
<h4>En Windows</h4>
<ol>
  <li>Ejecuta el archivo de instalación que descargaste. Windows puede mostrar <b>Windows protected your PC</b> (<b>Windows protegió tu PC</b>).</li>
  <li>Haz clic en <b>More info</b> (<b>Más información</b>) y luego en <b>Run anyway</b> (<b>Ejecutar de todos modos</b>).</li>
</ol>
<h4>En Linux</h4>
<ul>
  <li><b>.AppImage</b>: hazlo ejecutable (clic derecho → Propiedades → permitir ejecutar, o <code>chmod +x Pseudora_*.AppImage</code>) y ejecútalo.</li>
  <li><b>.deb</b> o <b>.rpm</b>: ábrelo con tu instalador de software, o en Debian y Ubuntu ejecuta <code>sudo apt install ./Pseudora_*.deb</code>.</li>
</ul>
<p>Cuando hay una versión nueva, la ventana <b>Updates</b> descarga el instalador por ti. Al abrirlo vuelves a estos pasos.</p>`,
    },
  },
];

export const UI_TEXT: Record<TutorialLang, Record<string, string>> = {
  en: {
    title: "Tutorial",
    lessons: "Lessons",
    next: "Next",
    previous: "Previous",
    close: "Close",
    openExample: "Open this example",
    exampleHint: "Opens the example in the editor. Your current flowchart is replaced (you'll be asked if it has unsaved changes).",
    of: "of",
    finish: "Finish",
  },
  es: {
    title: "Tutorial",
    lessons: "Lecciones",
    next: "Siguiente",
    previous: "Anterior",
    close: "Cerrar",
    openExample: "Abrir este ejemplo",
    exampleHint: "Abre el ejemplo en el editor. Reemplaza tu flowchart actual (te pregunta si tiene cambios sin guardar).",
    of: "de",
    finish: "Terminar",
  },
};
