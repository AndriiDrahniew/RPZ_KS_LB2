
const RADAR_URL = 'ws://localhost:21700';

const SPEED_OF_LIGHT = 299792458;
const MAX_DISTANCE = 142;
const MAX_AGE = 4;

let previousAngle = null;
let rotationCount = 0;

let targets = [];

const statusElement = document.getElementById('connectionStatus');
const angleElement = document.getElementById('scanAngle');
const targetCountElement = document.getElementById('targetCount');
const rotationElement = document.getElementById('rotationCount');

const layout = {
    title: {
        text: 'RADAR DISPLAY',
        font: {
            color: '#36d17c',
            size: 20
        }
    },

    paper_bgcolor: '#07130e',
    plot_bgcolor: '#07130e',

    font: {
        color: '#36d17c'
    },

    polar: {
        bgcolor: '#07130e',

        radialaxis: {
            range: [0, MAX_DISTANCE],
            title: {
                text: 'Distance (km)'
            },
            gridcolor: '#28543b',
            linecolor: '#36d17c',
            ticksuffix: ' km'
        },

        angularaxis: {
            direction: 'clockwise',
            rotation: 90,
            gridcolor: '#28543b',
            linecolor: '#36d17c'
        }
    },

    showlegend: false,
    margin: {
        l: 70,
        r: 70,
        t: 70,
        b: 70
    }
};

const initialData = [
    {
        type: 'scatterpolar',
        mode: 'markers',

        r: [],
        theta: [],

        marker: {
            size: 9,
            color: [],
            symbol: 'circle'
        },

        hovertemplate:
            'Angle: %{theta}°<br>' +
            'Distance: %{r:.2f} km' +
            '<extra></extra>'
    }
];

Plotly.newPlot(
    'radarPlot',
    initialData,
    layout,
    {
        responsive: true,
        displayModeBar: false
    }
);

function calculateDistance(time) {

    return (SPEED_OF_LIGHT * time) / 2000;

}


function updateRadar() {

    const distances = [];
    const angles = [];
    const powers = [];
    const opacities = [];
    const customData = [];

    targets.forEach(target => {

        distances.push(target.distance);
        angles.push(target.angle);

        // Логарифм мощности сигнала
        const logPower = Math.log10(
            Math.max(target.power, 0.000001)
        );

        powers.push(logPower);

        // Постепенное угасание точки
        const opacity = Math.max(
            0.08,
            1 - target.age / (MAX_AGE + 1)
        );

        opacities.push(opacity);

        // Дополнительные данные для подсказки
        customData.push(target.power);

    });

    const data = [
        {
            type: 'scatterpolar',
            mode: 'markers',

            r: distances,
            theta: angles,

            customdata: customData,

            marker: {

                size: 9,

                color: powers,

                colorscale: 'Turbo',

                cmin: -1,
                cmax: 5,

                showscale: true,

                colorbar: {
                    title: {
                        text: 'log10(Power)'
                    },
                    tickfont: {
                        color: '#36d17c'
                    },
                    titlefont: {
                        color: '#36d17c'
                    }
                },

                opacity: opacities

            },

            hovertemplate:
                'Angle: %{theta}°<br>' +
                'Distance: %{r:.2f} km<br>' +
                'Power: %{customdata:.3f}' +
                '<extra></extra>'
        }
    ];

    Plotly.react(
        'radarPlot',
        data,
        layout,
        {
            responsive: true,
            displayModeBar: false
        }
    );

    targetCountElement.textContent = targets.length;
    rotationElement.textContent = rotationCount;

}

function processRadarData(message) {

    const data = JSON.parse(message);

    const currentAngle = data.scanAngle;

    if (
        previousAngle !== null &&
        currentAngle < previousAngle
    ) {

        rotationCount++;

        targets.forEach(target => {
            target.age++;
        });

        targets = targets.filter(
            target => target.age <= MAX_AGE
        );

    }

    previousAngle = currentAngle;

    angleElement.textContent = currentAngle.toFixed(1);

    data.echoResponses.forEach(echo => {

        const distance = calculateDistance(echo.time);

        if (
            Number.isFinite(distance) &&
            distance >= 0 &&
            distance <= MAX_DISTANCE
        ) {

            targets.push({

                angle: currentAngle,
                distance: distance,
                power: echo.power,
                age: 0

            });

        }

    });

    updateRadar();

}

const socket = new WebSocket(RADAR_URL);

socket.onopen = () => {

    statusElement.textContent = 'Підключено';
    statusElement.style.backgroundColor = '#176b39';

    console.log('Підключено до радару');

};

socket.onmessage = (event) => {

    try {

        processRadarData(event.data);

    } catch (error) {

        console.error('Помилка обробки даних:', error);

    }

};

socket.onclose = () => {

    statusElement.textContent = "З'єднання закрито";
    statusElement.style.backgroundColor = '#8b2929';

    console.log("З'єднання з радаром закрито");

};

socket.onerror = (error) => {

    statusElement.textContent = 'Помилка підключення';

    console.error('Помилка WebSocket:', error);

};


// Існуючі налаштування радара
async function loadRadarConfig() {

    const configStatus = document.getElementById('configStatus');

    try {

        const response = await fetch(
            'http://localhost:21700/config'
        );

        if (!response.ok) {
            throw new Error('Не вдалося завантажити налаштування');
        }

        const config = await response.json();

        document.getElementById(
            'measurementsPerRotation'
        ).value = config.measurementsPerRotation;

        document.getElementById(
            'rotationSpeed'
        ).value = config.rotationSpeed;

        document.getElementById(
            'numberOfTargets'
        ).value = config.numberOfTargets;

        document.getElementById(
            'targetSpeed'
        ).value = config.targetSpeed;

        configStatus.textContent = 'Настройки загружены';

    } catch (error) {

        configStatus.textContent =
            'Ошибка загрузки настроек: ' + error.message;

        console.error(error);

    }

}


// Зміна налаштувань радара
async function updateRadarConfig(event) {

    event.preventDefault();

    const configStatus = document.getElementById('configStatus');

    const config = {

        measurementsPerRotation: Number(
            document.getElementById('measurementsPerRotation').value
        ),

        rotationSpeed: Number(
            document.getElementById('rotationSpeed').value
        ),

        numberOfTargets: Number(
            document.getElementById('numberOfTargets').value
        ),

        targetSpeed: Number(
            document.getElementById('targetSpeed').value
        )

    };

    if (
        !Number.isInteger(config.measurementsPerRotation) ||
        config.measurementsPerRotation < 1 ||
        config.measurementsPerRotation > 360 ||

        !Number.isFinite(config.rotationSpeed) ||
        config.rotationSpeed < 0.1 ||
        config.rotationSpeed > 60 ||

        !Number.isInteger(config.numberOfTargets) ||
        config.numberOfTargets < 1 ||
        config.numberOfTargets > 50 ||

        !Number.isFinite(config.targetSpeed) ||
        config.targetSpeed < 0 ||
        config.targetSpeed > 20000
    ) {

        configStatus.textContent = 'Некоректні значення параметрів';
        return;

    }

    try {

        const response = await fetch(
            'http://localhost:21700/config',
            {
                method: 'PUT',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify(config)
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || JSON.stringify(result)
            );
        }

        configStatus.textContent =
            'Налаштування змінені!';

        console.log('Нові налаштування:', result);

    } catch (error) {

        configStatus.textContent =
            'Помилка зміни налаштувань: ' + error.message;

        console.error(error);

    }

}


document.getElementById('radarConfigForm')
    .addEventListener('submit', updateRadarConfig);


loadRadarConfig();
