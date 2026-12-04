import { WeatherStateAbbr } from '../constants/weather-state-abbr.constant';
import { WeatherStateName } from '../constants/weather-state.constat';
import { Coordinates } from '../domain/entities/coordinates.entity';
import { Localization } from '../domain/entities/localization.entity';
import { OnEarthLocalization } from '../domain/entities/on-earth-localization.entity';
import { WeatherStateModel } from '../domain/models/weather-state.model';
import { WeatherModel } from '../domain/models/weather.model';
import {
	LocalizationQueries,
	WeatherService,
} from '../domain/services/weather.service';
import HttpService from './http.service';

const geocodingOpenMeteo = new HttpService({
	apiUrl: 'https://geocoding-api.open-meteo.com/v1',
	headers: {},
});

const openmeteo = new HttpService({
	apiUrl: 'https://api.open-meteo.com/v1',
	headers: {},
});

type OpenMeteoApiLocalizationItem = {
	id: number;
	name: string;
	latitude: number;
	longitude: number;
	elevation: number;
	feature_code: string;
	country_code: string;
	admin1_id: number;
	admin2_id: number;
	timezone: string;
	population: number;
	country_id: number;
	country: string;
	admin1: string;
	admin2: string;
};

type OpenMeteoApiForecast = {
	latitude: number;
	longitude: number;
	generationtime_ms: number;
	utc_offset_seconds: number;
	timezone: string;
	timezone_abbreviation: string;
	elevation: number;
	current_units: {
		time: string;
		interval: string;
		temperature_2m: string;
		relative_humidity_2m: string;
		surface_pressure: string;
		wind_speed_10m: string;
		weather_code: string;
	};
	current: {
		time: string;
		interval: number;
		temperature_2m: number;
		relative_humidity_2m: number;
		surface_pressure: number;
		wind_speed_10m: number;
		weather_code: number;
		temperature_2m_max: number[];
		temperature_2m_min: number[];
		wind_speed_10m_max: number[];
		wind_direction_10m_dominant?: number[];
		wind_direction_10m: number;
	};
	hourly_units: {
		time: string;
		temperature_2m: string;
		relative_humidity_2m: string;
		visibility: string;
		wind_speed_10m: string;
		surface_pressure: string;
		weather_code: string;
	};
	hourly: {
		time: string[];
		temperature_2m: number[];
		wind_direction_10m: number[];
		relative_humidity_2m: number[];
		visibility: number[];
		wind_speed_10m: number[];
		surface_pressure: number[];
		weather_code: number[];
		temperature_2m_max: number[];
		temperature_2m_min: number[];
		wind_speed_10m_max: number[];
		wind_direction_10m_dominant?: number[];
	};
	daily_units: {
		time: string;
		weather_code: string;
		temperature_2m_max: string;
		temperature_2m_min: string;
		wind_speed_10m_max: string;
	};
	daily: {
		time: string[];
		weather_code: number[];
		temperature_2m_max: number[];
		temperature_2m_min: number[];
		wind_speed_10m_max: number[];
		wind_direction_10m_dominant?: number[];
	};
};

function mapWmoCode(code: number): WeatherStateModel {
	switch (code) {
		case 0:
			return {
				name: 'Clear' as WeatherStateName,
				abbr: 'c' as WeatherStateAbbr,
				icon: '/img/weather/c.svg',
			};
		case 1:
		case 2:
			return {
				name: 'Light Cloud' as WeatherStateName,
				abbr: 'lc' as WeatherStateAbbr,
				icon: '/img/weather/lc.svg',
			};
		case 3:
			return {
				name: 'Heavy Cloud' as WeatherStateName,
				abbr: 'hc' as WeatherStateAbbr,
				icon: '/img/weather/hc.svg',
			};
		case 45:
		case 48:
			return {
				name: 'Heavy Cloud' as WeatherStateName,
				abbr: 'hc' as WeatherStateAbbr,
				icon: '/img/weather/hc.svg',
			};
		case 51:
		case 53:
		case 55:
		case 56:
		case 57:
		case 61:
		case 66:
			return {
				name: 'Light Rain' as WeatherStateName,
				abbr: 'lr' as WeatherStateAbbr,
				icon: '/img/weather/lr.svg',
			};
		case 63:
		case 65:
		case 67:
			return {
				name: 'Heavy Rain' as WeatherStateName,
				abbr: 'hr' as WeatherStateAbbr,
				icon: '/img/weather/hr.svg',
			};
		case 71:
		case 73:
		case 75:
		case 77:
		case 85:
		case 86:
			return {
				name: 'Snow' as WeatherStateName,
				abbr: 'sn' as WeatherStateAbbr,
				icon: '/img/weather/sn.svg',
			};
		case 80:
		case 81:
		case 82:
			return {
				name: 'Showers' as WeatherStateName,
				abbr: 's' as WeatherStateAbbr,
				icon: '/img/weather/s.svg',
			};
		case 95:
		case 96:
		case 99:
			return {
				name: 'Thunderstorm' as WeatherStateName,
				abbr: 't' as WeatherStateAbbr,
				icon: '/img/weather/t.svg',
			};
		default:
			return {
				name: 'Heavy Cloud' as WeatherStateName,
				abbr: 'hc' as WeatherStateAbbr,
				icon: '/img/weather/hc.svg',
			};
	}
}

function degToCompass(degrees: number): string {
	const directions = [
		'N',
		'NNE',
		'NE',
		'ENE',
		'E',
		'ESE',
		'SE',
		'SSE',
		'S',
		'SSW',
		'SW',
		'WSW',
		'W',
		'WNW',
		'NW',
		'NNW',
	];

	const normalized = ((degrees % 360) + 360) % 360;
	const index = Math.round(normalized / 22.5) % 16;

	return directions[index];
}

export default class OpenMeteoApiService implements WeatherService {
	private localizations = new Map<string, OpenMeteoApiLocalizationItem>();

	public async findLocalizations(
		params: LocalizationQueries,
	): Promise<Localization[]> {
		const response = await geocodingOpenMeteo.get(
			`/search?name=${params.query || ''}`,
		);
		const data: { results: Array<OpenMeteoApiLocalizationItem> } =
			await response.json();

		const result: Array<Localization> = data.results.map(item => {
			return {
				type: 'City',
				title: item.name,
				oeid: `${item.latitude}|${item.longitude}`,
				coordinates: new Coordinates({
					latitude: item.latitude,
					longitude: item.longitude,
				}),
			};
		});

		data.results.forEach(item => {
			this.localizations.set(`${item.latitude}|${item.longitude}`, item);
		});

		return result;
	}

	private getBrowserCoordinates(): Promise<{
		latitude: number;
		longitude: number;
	}> {
		return new Promise((resolve, reject) => {
			if (typeof navigator === 'undefined' || !navigator.geolocation) {
				reject(new Error('Geolocation is not supported in this environment'));
				return;
			}

			navigator.geolocation.getCurrentPosition(
				position => {
					resolve({
						latitude: position.coords.latitude,
						longitude: position.coords.longitude,
					});
				},
				error => {
					reject(
						new Error(`Unable to retrieve current location: ${error.message}`),
					);
				},
			);
		});
	}

	public async getOnEarthLocalization(
		woeid: number | string,
	): Promise<OnEarthLocalization> {
		const coords = String(woeid).split('|');

		if (coords.length !== 2) {
			throw new Error('Cannot split coordinates for localization');
		}

		const [latStr, lonStr] = coords;
		const latitude = Number(latStr);
		const longitude = Number(lonStr);

		if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
			throw new Error('Invalid latitude or longitude in woeid');
		}

		const query =
			`/forecast?latitude=${latitude}&longitude=${longitude}` +
			`&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,weather_code` +
			`&hourly=temperature_2m,relative_humidity_2m,visibility,wind_speed_10m,wind_direction_10m,surface_pressure,weather_code` +
			`&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_direction_10m_dominant` +
			`&timezone=auto`;

		const response = await openmeteo.get(query);

		if (!response.ok) {
			throw new Error(
				`Open-Meteo request failed with status ${response.status}`,
			);
		}

		const weatherData: OpenMeteoApiForecast = await response.json();
		const dailyDates: Array<string> = weatherData.daily?.time || [];
		const currentTemp: number = weatherData.current?.temperature_2m ?? 0;

		const weathers: Array<WeatherModel> = dailyDates.map(
			(date: string, index: number) => {
				const code: number =
					weatherData.daily?.weather_code?.[index] ??
					weatherData.current?.weather_code ??
					0;

				const windDeg: number =
					weatherData.hourly?.wind_direction_10m?.[index * 24] ??
					weatherData.current?.wind_direction_10m ??
					0;

				const windSpeed: number =
					weatherData.daily?.wind_speed_10m_max?.[index] ??
					weatherData.current?.wind_speed_10m ??
					0;

				const minTemp: number =
					weatherData.daily?.temperature_2m_min?.[index] ?? currentTemp;

				const maxTemp: number =
					weatherData.daily?.temperature_2m_max?.[index] ?? currentTemp;

				const visibility: number =
					weatherData.hourly?.visibility?.[index * 24] ?? 10000;

				return {
					id: index + 1,
					applicable_date: date,
					air_pressure: weatherData.current?.surface_pressure ?? 1013,
					humidity: weatherData.current?.relative_humidity_2m ?? 0,
					predictability: 100,
					state: mapWmoCode(code),
					temperature: {
						min: minTemp,
						max: maxTemp,
						current: index === 0 ? currentTemp : maxTemp,
						unity: 'celcius',
					},
					visibility,
					wind: {
						direction_compass: degToCompass(windDeg),
						direction: windDeg,
						speed: windSpeed,
					},
				};
			},
		);

		const parent = this.localizations.get(String(woeid));

		if (!parent) {
			throw new Error('Parent not found');
		}

		const result: OnEarthLocalization = {
			parent: {
				type: 'Country',
				title: parent.country,
				oeid: parent.id,
				coordinates: new Coordinates({
					latitude: parent.latitude,
					longitude: parent.longitude,
				}),
			},
			time: weatherData.current?.time || new Date().toISOString(),
			weathers,
			type: 'City',
			title: parent.name,
			coordinates: {
				latitude,
				longitude,
			},
		};

		return result;
	}

	public async getCurrentOnEarthLocalization(
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		_params: LocalizationQueries,
	): Promise<OnEarthLocalization> {
		const [, city] = Intl.DateTimeFormat()
			.resolvedOptions()
			.timeZone.split('/');

		const results = await this.findLocalizations({ query: city });
		const firstItem = results[0];

		return this.getOnEarthLocalization(firstItem.oeid);
	}
}
