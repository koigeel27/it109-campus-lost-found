// Small base class: models wrap the JSON from the services and add behaviour.
export class BaseModel {
  constructor(data = {}) {
    Object.assign(this, data)
  }
  static from(data) {
    return new this(data)
  }
  static fromList(list = []) {
    return list.map((entry) => new this(entry))
  }
}
